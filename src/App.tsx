import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { Shell } from './components/layout';
import { Spinner } from './components/ui';
import { useAuth } from './lib/auth';
import { ChangePassword, Login } from './pages/auth';
import { Dashboard } from './pages/staff/dashboard';
import { CandidateDetail, CandidatesList, PrivateRequests } from './pages/staff/candidates';
import { CandidateNew } from './pages/staff/candidateNew';
import { Costs, Guarantee, PlacementDetail, ProcessingBoard } from './pages/staff/processing';
import { AgentDetail, Agents, ClientDetail, Clients } from './pages/staff/clients';
import { InvoiceDetail, Invoices } from './pages/staff/invoices';
import { LedgerBulk, VoucherBulk } from './pages/staff/bulk';
import { CostCentres } from './pages/staff/costcentres';
import { Bills, CashBank, DayBook, LedgerStatement, Ledgers, Reconciliation, Unders, VoucherDetail, VoucherNew, Vouchers } from './pages/staff/accounting';
import { Ageing, BalanceSheet, CandidateWise, CashFlow, ClientWise, Payables, ProfitLoss, SalesReport, TrialBalance, VatReport, Withholding } from './pages/staff/reports';
import { Quotations, RecurringInvoices } from './pages/staff/sales';
import { Advances, FinancialYears } from './pages/staff/books';
import { EditLocks, Lists, Periods, SettingsPage, UsersRoles } from './pages/staff/settings';
import { CandidateCv, CvTemplates } from './pages/staff/cv';
import { PortalCandidate, PortalCandidates, PortalHome, PortalInvoice, PortalInvoices, PortalPrivate, PortalSelection, PortalSelections, PortalTeam, PortalTemplate } from './pages/portal/portal';
import { NotificationsPage } from './pages/notifications';

function Guard({ type, children }: { type: 'staff' | 'client'; children: ReactNode }) {
  const { user, ready } = useAuth();
  if (!ready) return <Spinner />;
  if (!user) return <Navigate to={type === 'client' ? '/login?portal=client' : '/login'} replace />;
  if (user.mustChangePassword) return <Navigate to="/account/password" replace />;
  if (user.type !== type) return <Navigate to={user.type === 'client' ? '/portal' : '/staff'} replace />;
  return <>{children}</>;
}

/** Old /staff/invoices and /staff/reports URLs (bookmarks, stored notifications) now live under /staff/accounting. */
function MoveToAccounting() {
  const l = useLocation();
  return <Navigate to={l.pathname.replace('/staff/', '/staff/accounting/') + l.search} replace />;
}

function Home() {
  const { user, ready } = useAuth();
  if (!ready) return <Spinner />;
  return <Navigate to={!user ? '/login' : user.type === 'client' ? '/portal' : '/staff'} replace />;
}

export function App() {
  const { ready } = useAuth();
  if (!ready) return <Spinner />;
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/account/password" element={<ChangePassword />} />
      <Route
        path="/staff"
        element={
          <Guard type="staff">
            <Shell portal={false} />
          </Guard>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="candidates" element={<CandidatesList />} />
        <Route path="candidates/new" element={<CandidateNew />} />
        <Route path="candidates/:id" element={<CandidateDetail />} />
        <Route path="candidates/:id/cv" element={<CandidateCv />} />
        <Route path="cv-templates" element={<CvTemplates />} />
        <Route path="private-requests" element={<PrivateRequests />} />
        <Route path="agents" element={<Agents />} />
        <Route path="agents/:id" element={<AgentDetail />} />
        <Route path="processing" element={<ProcessingBoard />} />
        <Route path="processing/:id" element={<PlacementDetail />} />
        <Route path="costs" element={<Costs />} />
        <Route path="guarantee" element={<Guarantee />} />
        <Route path="clients" element={<Clients />} />
        <Route path="clients/:id" element={<ClientDetail />} />
        <Route path="accounting/invoices" element={<Invoices />} />
        <Route path="accounting/invoices/:id" element={<InvoiceDetail />} />
        <Route path="accounting/quotations" element={<Quotations />} />
        <Route path="accounting/recurring" element={<RecurringInvoices />} />
        <Route path="accounting/advances" element={<Advances />} />
        <Route path="accounting/years" element={<FinancialYears />} />
        <Route path="invoices" element={<MoveToAccounting />} />
        <Route path="invoices/:id" element={<MoveToAccounting />} />
        <Route path="accounting/day-book" element={<DayBook />} />
        <Route path="accounting/vouchers" element={<Vouchers />} />
        <Route path="accounting/vouchers/new" element={<VoucherNew />} />
        <Route path="accounting/vouchers/bulk" element={<VoucherBulk />} />
        <Route path="accounting/vouchers/:id" element={<VoucherDetail />} />
        <Route path="accounting/cash" element={<CashBank kind="cash" />} />
        <Route path="accounting/bank" element={<CashBank kind="bank" />} />
        <Route path="accounting/cash-bank" element={<Navigate to="/staff/accounting/cash" replace />} />
        <Route path="accounting/ledgers" element={<Ledgers />} />
        <Route path="accounting/ledgers/bulk" element={<LedgerBulk />} />
        <Route path="accounting/ledgers/:id" element={<LedgerStatement />} />
        <Route path="accounting/unders" element={<Unders />} />
        <Route path="accounting/cost-centres" element={<CostCentres />} />
        <Route path="accounting/bills" element={<Bills />} />
        <Route path="accounting/reconciliation" element={<Reconciliation />} />
        <Route path="accounting/reports/trial-balance" element={<TrialBalance />} />
        <Route path="accounting/reports/profit-loss" element={<ProfitLoss />} />
        <Route path="accounting/reports/balance-sheet" element={<BalanceSheet />} />
        <Route path="accounting/reports/cash-flow" element={<CashFlow />} />
        <Route path="accounting/reports/payables" element={<Payables />} />
        <Route path="accounting/reports/withholding" element={<Withholding />} />
        <Route path="accounting/reports/candidate-wise" element={<CandidateWise />} />
        <Route path="accounting/reports/client-wise" element={<ClientWise />} />
        <Route path="accounting/reports/vat" element={<VatReport />} />
        <Route path="accounting/reports/ageing" element={<Ageing />} />
        <Route path="accounting/reports/sales" element={<SalesReport />} />
        <Route path="reports/*" element={<MoveToAccounting />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="settings/lists" element={<Lists />} />
        <Route path="settings/users" element={<UsersRoles />} />
        <Route path="settings/periods" element={<Periods />} />
        <Route path="settings/locks" element={<EditLocks />} />
        <Route path="notifications" element={<NotificationsPage />} />
      </Route>
      <Route
        path="/portal"
        element={
          <Guard type="client">
            <Shell portal />
          </Guard>
        }
      >
        <Route index element={<PortalHome />} />
        <Route path="candidates" element={<PortalCandidates />} />
        <Route path="candidates/:id" element={<PortalCandidate />} />
        <Route path="selections" element={<PortalSelections />} />
        <Route path="selections/:id" element={<PortalSelection />} />
        <Route path="invoices" element={<PortalInvoices />} />
        <Route path="invoices/:id" element={<PortalInvoice />} />
        <Route path="private-requests" element={<PortalPrivate />} />
        <Route path="cv-template" element={<PortalTemplate />} />
        <Route path="team" element={<PortalTeam />} />
        <Route path="notifications" element={<NotificationsPage />} />
      </Route>
      <Route path="*" element={<Home />} />
    </Routes>
  );
}
