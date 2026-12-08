'use client';

import { useCallback, useEffect, useState } from 'react';
import type { BankAccount, Client, CompanyProfile, CustomerInfo, LineItem, Product } from '@/lib/types';
import { CURRENCIES } from '@/lib/currencies';
import { adminFetch, errorMessage, loadList, responseError } from '@/lib/admin-api';
import { downloadCsv, type CsvColumn } from '@/lib/csv-export';
import { formatCurrency, recalcDocument } from '@/lib/money';
import { formatDate as fmtDate } from '@/lib/format-date';
import AdminLayout from './AdminLayout';
import ConfirmModal from './ConfirmModal';
import DocumentBankDetails from './DocumentBankDetails';
import DocumentPaper, { type PaperData } from './DocumentPaper';
import { RecordCard, RowButtons, type RowAction } from './DocumentList';
import {
  ClientPickerModal,
  CustomerFields,
  customerFromClient,
  FormSection,
  LineItemsEditor,
  lineItemsError,
  TotalsPanel,
} from './DocumentForm';
import EditorPanel from './EditorPanel';
import PreviewShell from './PreviewShell';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Fab,
  Field,
  FilterChips,
  inputClass,
  ListSkeleton,
  Notice,
  PageHeader,
} from './ui';
import { useEditor } from './useEditor';

export type DocBase = {
  id: string;
  number: string;
  customer: CustomerInfo;
  lineItems: LineItem[];
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  discount: number;
  total: number;
  currency: string;
  notes?: string;
  bankAccounts?: BankAccount[] | null;
};

export type ActionContext = {
  notify: (message: string) => void;
  reload: () => Promise<void>;
  /** Run an async action with the action buttons disabled meanwhile. */
  guard: (work: () => Promise<void>) => Promise<void>;
};

export interface DocumentsConfig<T extends DocBase> {
  noun: string;
  plural: string;
  /** API segment, e.g. "invoices" -> /api/admin/invoices */
  path: string;
  idPrefix: string;
  blank: () => T;
  statuses?: readonly string[];
  primaryDate: (doc: T) => string;
  secondary?: { header: string; get: (doc: T) => string };
  toPaper: (doc: T) => PaperData;
  /** Document type for send-document; omit when emailing isn't supported. */
  emailType?: 'Invoice' | 'Quote' | 'Receipt';
  bankDetails?: boolean;
  /** Document-specific fields (dates, status, ...) rendered in the Details card. */
  renderFields: (doc: T, set: (patch: Partial<T>) => void) => React.ReactNode;
  stats: (docs: T[]) => React.ReactNode;
  csvColumns: CsvColumn<T>[];
  validate?: (doc: T) => string | null;
  extraActions?: (doc: T, ctx: ActionContext) => RowAction[];
  /** Extra confirmation text for risky deletes; adds ?confirm=1 to the request. */
  deleteWarning?: (doc: T) => string | null;
  /** Reason the items/totals/currency are frozen, or null. */
  lockedReason?: (doc: T) => string | null;
  /** Status badge for a row (defaults to doc.status). */
  badge?: (doc: T) => { status: string; label?: string } | null;
}

function statusOf(doc: object): string | undefined {
  const value = (doc as { status?: unknown }).status;
  return typeof value === 'string' ? value : undefined;
}

export default function DocumentsAdmin<T extends DocBase>({ config }: { config: DocumentsConfig<T> }) {
  const [docs, setDocs] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [message, setMessage] = useState('');
  const dismissMessage = useCallback(() => setMessage(''), []);
  const editor = useEditor<T>();
  const { value: editing, update: setEditing } = editor;
  const [lock, setLock] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState<T | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [clientPicker, setClientPicker] = useState(false);
  const [deleting, setDeleting] = useState<T | null>(null);
  const [filter, setFilter] = useState('all');

  const reload = useCallback(async () => {
    try {
      setDocs(await loadList<T>(`/api/admin/${config.path}`, config.plural.toLowerCase()));
      setLoadFailed(false);
    } catch (error) {
      setLoadFailed(true);
      setMessage(errorMessage(error, `Couldn't load ${config.plural.toLowerCase()}.`));
    } finally {
      setLoading(false);
    }
  }, [config.path, config.plural]);

  useEffect(() => {
    void reload();
    adminFetch('/api/admin/company').then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) setCompany(d); }).catch(() => {});
    fetch('/api/products').then((r) => (r.ok ? r.json() : [])).then(setProducts).catch(() => {});
    loadList<Client>('/api/admin/clients', 'clients').then(setClients).catch(() => {});
  }, [reload]);

  const exists = (doc: T) => docs.some((d) => d.id === doc.id);

  const openEditor = (doc?: T) => {
    setFormError('');
    if (doc) {
      setLock(config.lockedReason?.(doc) ?? null);
      editor.open(recalcDocument({ ...doc }));
    } else {
      setClientPicker(true);
    }
  };

  const startWithCustomer = (customer?: CustomerInfo) => {
    const blank = config.blank();
    setLock(null);
    const vat = company?.vatRate;
    const defaultTax = typeof vat === 'number' && Number.isFinite(vat) && vat >= 0 ? vat : 15;
    editor.open({
      ...blank,
      ...(config.path !== 'delivery-notes' ? { taxRate: defaultTax } : {}),
      id: `${config.idPrefix}-${Date.now()}`,
      ...(customer ? { customer } : {}),
    });
    setClientPicker(false);
  };

  const set = (patch: Partial<T>) =>
    setEditing((prev) => (prev ? recalcDocument({ ...prev, ...patch }) : prev));

  const save = async () => {
    if (!editing) return;
    const doc = recalcDocument(editing);
    const problem =
      (!doc.customer.name.trim() && 'Add a customer name before saving.') ||
      lineItemsError(doc.lineItems) ||
      config.validate?.(doc) ||
      null;
    if (problem) {
      setFormError(problem);
      return;
    }
    setFormError('');
    setSaving(true);
    try {
      const isNew = !exists(doc);
      const res = await adminFetch(isNew ? `/api/admin/${config.path}` : `/api/admin/${config.path}/${doc.id}`, {
        method: isNew ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(doc),
      });
      if (!res.ok) {
        setFormError(await responseError(res, `We couldn't save this ${config.noun.toLowerCase()}. Please try again.`));
        return;
      }
      const saved = (await res.json()) as T;
      setMessage(`${config.noun} ${isNew ? `${saved.number} created` : 'updated'}`);
      editor.close();
      void reload();
    } catch (error) {
      setFormError(errorMessage(error, 'We could not reach the server. Check your connection and try again.'));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    const doc = deleting;
    if (!doc) return;
    setDeleting(null);
    try {
      const warn = config.deleteWarning?.(doc);
      const res = await adminFetch(`/api/admin/${config.path}/${doc.id}${warn ? '?confirm=1' : ''}`, { method: 'DELETE' });
      if (!res.ok) {
        setMessage(await responseError(res, `Couldn't delete the ${config.noun.toLowerCase()}.`));
        return;
      }
      setMessage(`${config.noun} ${doc.number} deleted`);
      void reload();
    } catch (error) {
      setMessage(errorMessage(error, `Couldn't delete the ${config.noun.toLowerCase()}.`));
    }
  };

  const download = async (doc: T) => {
    setDownloading(true);
    try {
      const { downloadServerPdf } = await import('@/lib/pdf');
      await downloadServerPdf(`/api/admin/${config.path}/${encodeURIComponent(doc.id)}/pdf?download=1`, `${doc.number}.pdf`);
    } catch (error) {
      setMessage(errorMessage(error, 'Failed to generate PDF'));
    } finally {
      setDownloading(false);
    }
  };

  const sendEmail = async (doc: T) => {
    if (!config.emailType) return;
    if (!doc.customer.email || !doc.customer.email.includes('@')) {
      setMessage('Customer email is required to send this document.');
      return;
    }
    setSending(true);
    try {
      const res = await adminFetch('/api/admin/send-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: doc.customer.email, documentType: config.emailType, documentId: doc.id }),
      });
      setMessage(res.ok ? 'Email sent successfully' : await responseError(res, 'Failed to send email'));
    } catch (error) {
      setMessage(errorMessage(error, 'Failed to send email'));
    } finally {
      setSending(false);
    }
  };

  const ctx: ActionContext = {
    notify: setMessage,
    reload,
    guard: async (work) => {
      setBusy(true);
      try {
        await work();
      } finally {
        setBusy(false);
      }
    },
  };

  const extra = (doc: T) =>
    (config.extraActions?.(doc, ctx) ?? []).map((a) => ({ ...a, disabled: a.disabled || busy }));

  const visible = filter === 'all' ? docs : docs.filter((d) => statusOf(d) === filter);
  const counts: Record<string, number> = { all: docs.length };
  for (const s of config.statuses ?? []) counts[s] = docs.filter((d) => statusOf(d) === s).length;

  const rowActions = (doc: T): Array<RowAction & { primary?: boolean }> => [
    { label: 'Preview', onClick: () => setPreviewing(doc) },
    { label: 'PDF', onClick: () => void download(doc), disabled: downloading, primary: true },
    { label: 'Edit', onClick: () => openEditor(doc) },
    ...extra(doc),
    { label: 'Delete', onClick: () => setDeleting(doc), danger: true },
  ];

  const menuActions = (doc: T): RowAction[] => [
    { label: 'Edit', onClick: () => openEditor(doc) },
    ...(config.emailType && doc.customer.email ? [{ label: 'Send by email', onClick: () => void sendEmail(doc), disabled: sending }] : []),
    ...extra(doc),
    { label: 'Delete', onClick: () => setDeleting(doc), danger: true },
  ];

  const badgeFor = (doc: T) => config.badge?.(doc) ?? (statusOf(doc) ? { status: statusOf(doc) as string } : null);
  const warning = deleting ? config.deleteWarning?.(deleting) : null;
  const previewEmail = previewing && config.emailType && previewing.customer.email.includes('@') ? () => void sendEmail(previewing) : undefined;
  const previewExtra = previewing
    ? extra(previewing).map((a) => (
        <Button key={a.label} variant="secondary" size="sm" onClick={a.onClick} disabled={a.disabled}>
          {a.label}
        </Button>
      ))
    : null;

  return (
    <AdminLayout>
      <main className="px-4 py-6 pb-24 sm:px-6 sm:pb-6 lg:px-8">
        <Notice message={message} onDismiss={dismissMessage} />

        <PageHeader
          title={config.plural}
          actions={
            <>
              <Button
                variant="secondary"
                disabled={docs.length === 0}
                onClick={() =>
                  downloadCsv(`${config.path}-${new Date().toISOString().slice(0, 10)}.csv`, config.csvColumns, docs)
                }
              >
                Export CSV
              </Button>
              {/* Wrapper controls visibility: Button's own inline-flex would override `hidden`.
                  Shown from sm up, exactly where the floating "+ New" (sm:hidden) disappears. */}
              <span className="hidden sm:contents">
                <Button variant="accent" onClick={() => openEditor()}>
                  + New {config.noun}
                </Button>
              </span>
            </>
          }
        />

        <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{config.stats(docs)}</div>

        {config.statuses ? (
          <FilterChips
            options={[{ value: 'all', label: 'All' }, ...config.statuses.map((s) => ({ value: s, label: s }))]}
            value={filter}
            onChange={setFilter}
            counts={counts}
          />
        ) : null}

        {loading ? (
          <ListSkeleton />
        ) : loadFailed && docs.length === 0 ? (
          <EmptyState
            title={`Couldn't load ${config.plural.toLowerCase()}`}
            description="Check your connection and try again."
            action={<Button variant="primary" onClick={() => { setLoading(true); void reload(); }}>Retry</Button>}
          />
        ) : visible.length === 0 ? (
          <EmptyState
            title={docs.length === 0 ? `No ${config.plural.toLowerCase()} yet` : `No ${filter} ${config.plural.toLowerCase()}`}
            action={docs.length === 0 ? <Button variant="accent" onClick={() => openEditor()}>Create first {config.noun.toLowerCase()}</Button> : undefined}
          />
        ) : (
          <>
            <div className="space-y-3 md:hidden">
              {visible.map((doc) => {
                const badge = badgeFor(doc);
                return (
                  <RecordCard
                    key={doc.id}
                    title={doc.number}
                    subtitle={doc.customer.name || '-'}
                    date={fmtDate(config.primaryDate(doc))}
                    amount={config.path === 'delivery-notes' ? undefined : formatCurrency(doc.total, doc.currency)}
                    status={badge?.status}
                    statusLabel={badge?.label}
                    secondary={{ label: 'Preview', onClick: () => setPreviewing(doc) }}
                    primary={{ label: 'PDF', onClick: () => void download(doc), disabled: downloading }}
                    menu={menuActions(doc)}
                  />
                );
              })}
            </div>

            <Card className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-100 text-left text-xs uppercase tracking-wide text-zinc-500">
                    <th className="px-4 py-3 font-semibold">Number</th>
                    <th className="px-4 py-3 font-semibold">Customer</th>
                    <th className="px-4 py-3 font-semibold">Date</th>
                    {config.secondary ? <th className="px-4 py-3 font-semibold">{config.secondary.header}</th> : null}
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 text-right font-semibold">Total</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((doc) => {
                    const badge = badgeFor(doc);
                    return (
                      <tr key={doc.id} className="border-b border-zinc-50 transition-colors duration-150 last:border-0 hover:bg-zinc-50">
                        <td className="px-4 py-3 font-medium text-zinc-900">{doc.number}</td>
                        <td className="px-4 py-3 text-zinc-700">{doc.customer.name || '-'}</td>
                        <td className="px-4 py-3 text-zinc-600">{fmtDate(config.primaryDate(doc))}</td>
                        {config.secondary ? <td className="px-4 py-3 text-zinc-600">{fmtDate(config.secondary.get(doc))}</td> : null}
                        <td className="px-4 py-3">{badge ? <Badge status={badge.status} label={badge.label} /> : null}</td>
                        <td className="px-4 py-3 text-right font-medium tabular-nums text-zinc-900">{formatCurrency(doc.total, doc.currency)}</td>
                        <td className="px-4 py-3"><RowButtons actions={rowActions(doc)} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
          </>
        )}

        <Fab label={`New ${config.noun}`} onClick={() => openEditor()} />

        {editing ? (
          <EditorPanel
            title={`${exists(editing) ? 'Edit' : 'New'} ${config.noun}`}
            dirty={editor.dirty}
            onClose={editor.close}
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
            saving={saving}
            saveLabel={`Save ${config.noun}`}
            summary={{ label: 'Total', value: formatCurrency(editing.total, editing.currency) }}
            escapeDisabled={clientPicker}
            extraActions={
              exists(editing) ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    if (editor.dirty) setMessage('Save your changes first, then download the PDF.');
                    else void download(editing);
                  }}
                  disabled={downloading}
                  className="w-full sm:w-auto"
                >
                  {downloading ? 'Generating…' : 'Download PDF'}
                </Button>
              ) : null
            }
          >
            {formError ? (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {formError}
              </div>
            ) : null}
            {lock ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{lock}</div>
            ) : null}

            <CustomerFields
              value={editing.customer}
              onChange={(customer) => setEditing((prev) => (prev ? { ...prev, customer } : prev))}
              onPickClient={() => setClientPicker(true)}
            />

            <fieldset disabled={Boolean(lock)} className="min-w-0 space-y-6">
              <LineItemsEditor
                items={editing.lineItems}
                currency={editing.currency}
                products={products}
                onChange={(lineItems) => set({ lineItems } as Partial<T>)}
              />
              <TotalsPanel
                currency={editing.currency}
                value={editing}
                onChange={(changes) => set(changes as Partial<T>)}
              />
            </fieldset>

            <FormSection title="Details">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Number">
                  {(id) => (
                    <input
                      id={id}
                      value={editing.number}
                      onChange={(e) => set({ number: e.target.value } as Partial<T>)}
                      placeholder="Assigned automatically"
                      className={inputClass}
                    />
                  )}
                </Field>
                <Field label="Currency">
                  {(id) => (
                    <select
                      id={id}
                      value={editing.currency}
                      disabled={Boolean(lock)}
                      onChange={(e) => set({ currency: e.target.value } as Partial<T>)}
                      className={inputClass}
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  )}
                </Field>
                {config.renderFields(editing, set)}
                <Field label="Notes" className="sm:col-span-2">
                  {(id) => (
                    <textarea
                      id={id}
                      rows={3}
                      value={editing.notes || ''}
                      onChange={(e) => set({ notes: e.target.value } as Partial<T>)}
                      className={inputClass}
                      placeholder="Payment terms, notes…"
                    />
                  )}
                </Field>
              </div>
            </FormSection>

            {config.bankDetails ? (
              <DocumentBankDetails
                value={editing.bankAccounts}
                defaults={company?.bankAccounts || []}
                onChange={(bankAccounts) => setEditing((prev) => (prev ? { ...prev, bankAccounts } : prev))}
              />
            ) : null}
          </EditorPanel>
        ) : null}

        {clientPicker ? (
          <ClientPickerModal
            clients={clients}
            onClose={() => setClientPicker(false)}
            onSelect={(client) => {
              if (editing) {
                setEditing((prev) => (prev ? { ...prev, customer: customerFromClient(client) } : prev));
                setClientPicker(false);
              } else {
                startWithCustomer(customerFromClient(client));
              }
            }}
            onCreated={(client) => setClients((prev) => [...prev, client].sort((a, b) => a.name.localeCompare(b.name)))}
            onSkip={editing ? undefined : () => startWithCustomer()}
            onError={setMessage}
          />
        ) : null}

        {previewing ? (
          <PreviewShell
            title={`${config.noun} ${previewing.number}`}
            onClose={() => setPreviewing(null)}
            onDownload={() => void download(previewing)}
            downloading={downloading}
            onEmail={previewEmail}
            emailing={sending}
            extra={previewExtra}
            status={statusOf(previewing)}
          >
            <DocumentPaper data={config.toPaper(previewing)} company={company} />
          </PreviewShell>
        ) : null}

        <ConfirmModal
          open={Boolean(deleting)}
          title={warning ? `Delete ${config.noun.toLowerCase()}?` : `Delete this ${config.noun.toLowerCase()}?`}
          message={
            warning ??
            `${deleting?.number ?? ''} will be permanently deleted. This can't be undone.`
          }
          confirmLabel={warning ? 'Delete anyway' : 'Delete'}
          onConfirm={() => void confirmDelete()}
          onCancel={() => setDeleting(null)}
        />
      </main>
    </AdminLayout>
  );
}
