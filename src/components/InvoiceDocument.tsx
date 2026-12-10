import { amt, date, label, money } from '../lib/format';
import type { InvoiceData } from '../pages/staff/invoices';
import { Pill } from './ui';

interface InvoiceDocumentProps {
  i: InvoiceData;
  showSeal?: boolean;
  sealSrc?: string;
}

/**
 * Waits for invoice images (logo/seal) to decode and sets document.title to the invoice number
 * during print so "Save as PDF" suggests a clean filename.
 */
export async function printInvoice(invoiceNo: string) {
  const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('.invoice-paper img'));
  await Promise.all(imgs.map((img) => img.decode().catch(() => undefined)));

  const prevTitle = document.title;
  const onBefore = () => {
    document.title = invoiceNo;
  };
  const onAfter = () => {
    document.title = prevTitle;
    window.removeEventListener('beforeprint', onBefore);
    window.removeEventListener('afterprint', onAfter);
  };
  window.addEventListener('beforeprint', onBefore);
  window.addEventListener('afterprint', onAfter);
  document.title = invoiceNo;
  window.print();
  // Fallback restore in case afterprint does not fire in a given browser
  window.setTimeout(() => {
    if (document.title === invoiceNo) document.title = prevTitle;
  }, 1500);
}

/**
 * Single reusable invoice "paper" component for staff, client portal, and print/PDF.
 * Always renders with light tokens regardless of app theme.
 */
export function InvoiceDocument({ i, showSeal = true, sealSrc }: InvoiceDocumentProps) {
  const itemLines = i.lines.filter((l) => l.kind !== 'tax');

  return (
    <article
      className="invoice-paper mx-auto w-full max-w-[820px] overflow-hidden rounded-2xl border border-border border-t-4 border-t-primary bg-white p-5 shadow-sm sm:p-8 lg:p-10 print:w-full print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none"
      data-a
    >
      {/* Header */}
      <header className="flex flex-col gap-6 sm:flex-row sm:justify-between print:flex-row print:justify-between">
        <div className="space-y-2">
          <img
            src="/careall-logo.png"
            alt="Careall"
            width={1024}
            height={792}
            loading="eager"
            decoding="sync"
            className="h-14 w-auto object-contain sm:h-16 print:h-[18mm]"
          />
          <div>
            <div className="text-base font-semibold text-text">{i.company.name}</div>
            {i.company.address && (
              <p className="mt-0.5 max-w-xs whitespace-pre-line text-sm leading-relaxed text-muted">
                {i.company.address}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-1.5 sm:text-right print:text-right">
          <h1 className="text-3xl font-bold tracking-tight text-primary">INVOICE</h1>
          <div className="text-base font-semibold tabular-nums text-text">{i.invoiceNo}</div>
          <div className="text-sm tabular-nums text-muted">
            Issued <time dateTime={i.issueDate}>{date(i.issueDate)}</time> · Due{' '}
            <time dateTime={i.dueDate}>{date(i.dueDate)}</time>
          </div>
          <div className="pt-1">
            <Pill s={i.displayStatus} />
          </div>
        </div>
      </header>

      <hr className="my-6 border-0 border-t border-border" />

      {/* Parties */}
      <section className="grid gap-6 sm:grid-cols-2 print:grid-cols-2" aria-label="Invoice parties">
        <div className="min-w-0 space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Bill to</div>
          <div className="text-base font-semibold text-text">{i.organisation.name}</div>
          {i.partner && <div className="text-sm text-text">{i.partner}</div>}
          {i.customerDetails && (
            <div className="whitespace-pre-line text-sm text-muted break-words [overflow-wrap:anywhere]">
              {i.customerDetails}
            </div>
          )}
          {(i.organisation.contactName || i.organisation.contactEmail || i.organisation.contactPhone) && (
            <div className="text-sm text-muted break-words [overflow-wrap:anywhere]">
              {[i.organisation.contactName, i.organisation.contactEmail, i.organisation.contactPhone]
                .filter(Boolean)
                .join(' · ')}
            </div>
          )}
        </div>

        {i.candidate && (
          <div className="min-w-0 space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Candidate</div>
            <div className="text-base font-semibold text-text">{i.candidate.fullName}</div>
            <div className="text-sm tabular-nums text-muted">{i.candidate.refNo}</div>
          </div>
        )}
      </section>

      {/* Line items table */}
      <div className="mt-6 overflow-x-auto print:overflow-visible">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-surface-2 text-[11px] uppercase tracking-wider text-muted">
              <th scope="col" className="w-12 px-4 py-3 text-left font-semibold">
                #
              </th>
              <th scope="col" className="px-4 py-3 text-left font-semibold">
                Description
              </th>
              <th scope="col" className="w-36 px-4 py-3 text-right font-semibold">
                Amount ({i.currency})
              </th>
            </tr>
          </thead>
          <tbody>
            {itemLines.map((l) => (
              <tr key={l.id} className="border-b border-border">
                <td className="px-4 py-3.5 tabular-nums text-muted">{l.lineNo}</td>
                <td className="px-4 py-3.5 text-text">{l.description}</td>
                <td className="px-4 py-3.5 text-right tabular-nums font-medium text-text">
                  {amt(l.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Totals block */}
      <div className="avoid-break mt-6 ml-auto w-full sm:w-80 print:w-80">
        <dl className="space-y-2">
          <div className="flex items-center justify-between px-1 text-sm tabular-nums">
            <dt className="text-muted">Subtotal</dt>
            <dd className="font-medium text-text">{amt(i.subtotal)}</dd>
          </div>
          <div className="flex items-center justify-between px-1 text-sm tabular-nums">
            <dt className="text-muted">Tax {i.taxRate}%</dt>
            <dd className="font-medium text-text">{amt(i.taxAmount)}</dd>
          </div>
          <div className="flex items-center justify-between rounded-xl border-y border-primary/30 bg-primary/10 px-4 py-3">
            <dt className="text-sm font-semibold text-text">Total</dt>
            <dd className="text-lg font-bold tabular-nums text-primary">
              {money(i.total, i.currency)}
            </dd>
          </div>
        </dl>
      </div>

      {/* Payment status & notes */}
      {i.payment && (
        <p className="avoid-break mt-5 inline-flex items-center rounded-full bg-success-soft px-3 py-1 text-xs font-semibold text-success">
          Paid in full on {date(i.payment.paidOn)} by {label(i.payment.method)}{' '}
          {i.payment.reference ? `(ref ${i.payment.reference})` : ''}
        </p>
      )}
      {i.notes && <p className="avoid-break mt-4 text-sm leading-relaxed text-muted">{i.notes}</p>}

      {/* Footer note + optional company seal */}
      <footer className="avoid-break mt-10 flex items-end justify-between gap-6">
        <p className="max-w-sm text-xs leading-relaxed text-muted">
          Payment in full only. Please quote {i.invoiceNo} with your transfer.
        </p>
        {showSeal && sealSrc && (
          <img
            src={sealSrc}
            alt="Careall company seal"
            draggable={false}
            loading="eager"
            decoding="sync"
            className="h-auto w-24 select-none sm:w-32 print:w-[34mm]"
          />
        )}
      </footer>
    </article>
  );
}
