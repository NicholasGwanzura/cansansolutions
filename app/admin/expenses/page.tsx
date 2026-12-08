'use client';

import { useState, useEffect, useCallback } from 'react';
import type { Expense, ExpenseCategory } from '@/lib/types';
import { CURRENCIES } from '@/lib/currencies';
import { adminFetch, errorMessage, loadList, responseError } from '@/lib/admin-api';
import { downloadCsv } from '@/lib/csv-export';
import { formatCurrency, sumByCurrency } from '@/lib/money';
import AdminLayout from '../components/AdminLayout';
import ConfirmModal from '../components/ConfirmModal';
import EditorPanel from '../components/EditorPanel';
import { RecordCard, RowButtons } from '../components/DocumentList';
import { useEditor } from '../components/useEditor';
import {
  Button,
  Card,
  EmptyState,
  Fab,
  Field,
  inputClass,
  ListSkeleton,
  MoneyLines,
  Notice,
  PageHeader,
  StatCard,
} from '../components/ui';

const CATEGORIES: { value: ExpenseCategory; label: string }[] = [
  { value: 'rent', label: 'Rent' },
  { value: 'utilities', label: 'Utilities' },
  { value: 'salaries', label: 'Salaries' },
  { value: 'inventory', label: 'Inventory' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'transport', label: 'Transport' },
  { value: 'equipment', label: 'Equipment' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'taxes', label: 'Taxes' },
  { value: 'other', label: 'Other' },
];

const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  rent: 'bg-purple-100 text-purple-700',
  utilities: 'bg-blue-100 text-blue-700',
  salaries: 'bg-indigo-100 text-indigo-700',
  inventory: 'bg-orange-100 text-orange-700',
  marketing: 'bg-pink-100 text-pink-700',
  transport: 'bg-teal-100 text-teal-700',
  equipment: 'bg-cyan-100 text-cyan-700',
  maintenance: 'bg-yellow-100 text-yellow-700',
  taxes: 'bg-red-100 text-red-700',
  other: 'bg-zinc-100 text-zinc-600',
};

const fmtCurrency = formatCurrency;

function fmtDate(dateStr: string) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return Number.isNaN(d.getTime()) ? dateStr : d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function emptyExpense(): Expense {
  return {
    id: '',
    date: new Date().toISOString().split('T')[0],
    category: 'other',
    description: '',
    amount: 0,
    currency: 'USD',
    vendor: '',
    notes: '',
  };
}

const categoryLabel = (value: string) => CATEGORIES.find((c) => c.value === value)?.label || value;

export default function ExpensesAdmin() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const editor = useEditor<Expense>();
  const { value: editing, update: setEditing } = editor;
  const [amountDraft, setAmountDraft] = useState<string | undefined>();
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const dismissMessage = useCallback(() => setMessage(''), []);
  const [deleting, setDeleting] = useState<Expense | null>(null);

  // Filters
  const [filterMonth, setFilterMonth] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchExpenses = useCallback(async () => {
    try {
      setExpenses(await loadList<Expense>('/api/admin/expenses', 'expenses'));
    } catch (error) {
      setMessage(errorMessage(error, "Couldn't load expenses."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchExpenses();
  }, [fetchExpenses]);

  const saveExpense = async (expense: Expense) => {
    if (!expense.description.trim()) {
      setFormError('Add a description.');
      return;
    }
    if (!Number.isFinite(expense.amount) || expense.amount <= 0) {
      setFormError('Enter an amount greater than 0.');
      return;
    }
    setFormError('');
    setSaving(true);
    try {
      const isNew = !expenses.some((e) => e.id === expense.id);
      const res = await adminFetch(isNew ? '/api/admin/expenses' : `/api/admin/expenses/${expense.id}`, {
        method: isNew ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(expense),
      });
      if (!res.ok) {
        setFormError(await responseError(res, "Couldn't save the expense. Please try again."));
        return;
      }
      setMessage(isNew ? 'Expense created' : 'Expense updated');
      editor.close();
      void fetchExpenses();
    } catch (error) {
      setFormError(errorMessage(error, 'We could not reach the server. Check your connection.'));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    const target = deleting;
    setDeleting(null);
    if (!target) return;
    try {
      const res = await adminFetch(`/api/admin/expenses/${target.id}`, { method: 'DELETE' });
      if (!res.ok) {
        setMessage(await responseError(res, "Couldn't delete the expense."));
        return;
      }
      setMessage('Expense deleted');
      void fetchExpenses();
    } catch (error) {
      setMessage(errorMessage(error, "Couldn't delete the expense."));
    }
  };

  const startEdit = (e?: Expense) => {
    setFormError('');
    setAmountDraft(undefined);
    editor.open(e ? { ...e } : { ...emptyExpense(), id: `exp-${Date.now()}` });
  };

  const monthOptions = Array.from(new Set(expenses.filter((e) => e.date).map((e) => e.date.substring(0, 7)))).sort().reverse();

  const filtered = expenses.filter((e) => {
    if (filterMonth && !e.date.startsWith(filterMonth)) return false;
    if (filterCategory && e.category !== filterCategory) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      if (!e.description.toLowerCase().includes(q) && !e.vendor.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  // Stats (grouped per currency, never summed across currencies)
  const now = new Date();
  const thisMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const totals = sumByCurrency(expenses, (e) => e.currency, (e) => e.amount);
  const thisMonth = sumByCurrency(expenses.filter((e) => e.date.startsWith(thisMonthKey)), (e) => e.currency, (e) => e.amount);
  const categoryCounts: Record<string, number> = {};
  for (const e of expenses) categoryCounts[e.category] = (categoryCounts[e.category] || 0) + 1;
  const topCategory = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1])[0];

  return (
    <AdminLayout>
      <main className="px-4 py-6 pb-24 sm:px-6 sm:pb-6 lg:px-8">
        <Notice message={message} onDismiss={dismissMessage} />

        <PageHeader
          title="Expenses"
          actions={
            <>
              <Button
                variant="secondary"
                disabled={expenses.length === 0}
                onClick={() =>
                  downloadCsv(
                    `expenses-${new Date().toISOString().slice(0, 10)}.csv`,
                    [
                      { header: 'Date', get: (e: Expense) => e.date },
                      { header: 'Category', get: (e: Expense) => e.category },
                      { header: 'Description', get: (e: Expense) => e.description },
                      { header: 'Vendor', get: (e: Expense) => e.vendor },
                      { header: 'Amount', get: (e: Expense) => e.amount.toFixed(2) },
                      { header: 'Currency', get: (e: Expense) => e.currency },
                      { header: 'Notes', get: (e: Expense) => e.notes || '' },
                    ],
                    expenses,
                  )
                }
              >
                Export CSV
              </Button>
              <Button variant="accent" onClick={() => startEdit()} className="hidden sm:inline-flex">
                + New Expense
              </Button>
            </>
          }
        />

        <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatCard label="Total expenses">
            <MoneyLines entries={totals} format={fmtCurrency} />
          </StatCard>
          <StatCard label="This month">
            <span className="text-red-600">
              <MoneyLines entries={thisMonth} format={fmtCurrency} />
            </span>
          </StatCard>
          <StatCard label="Top category" hint={topCategory ? `${topCategory[1]} entries` : undefined}>
            {topCategory ? categoryLabel(topCategory[0]) : '-'}
          </StatCard>
          <StatCard label="Entries">{expenses.length}</StatCard>
        </div>

        <div className="mb-4 grid grid-cols-1 gap-3 sm:flex sm:flex-wrap">
          <select aria-label="Filter by month" value={filterMonth} onChange={(e) => setFilterMonth(e.target.value)} className={`${inputClass} sm:w-auto`}>
            <option value="">All months</option>
            {monthOptions.map((m) => (
              <option key={m} value={m}>{new Date(m + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</option>
            ))}
          </select>
          <select aria-label="Filter by category" value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} className={`${inputClass} sm:w-auto`}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          <input
            aria-label="Search expenses"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search description or vendor…"
            className={`${inputClass} sm:min-w-[220px] sm:flex-1`}
          />
        </div>

        {loading ? (
          <ListSkeleton />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No expenses found"
            action={<Button variant="accent" onClick={() => startEdit()}>Add first expense</Button>}
          />
        ) : (
          <>
            <div className="space-y-3 md:hidden">
              {filtered.map((exp) => (
                <RecordCard
                  key={exp.id}
                  title={exp.description}
                  subtitle={exp.vendor || categoryLabel(exp.category)}
                  date={fmtDate(exp.date)}
                  amount={fmtCurrency(exp.amount, exp.currency)}
                  secondary={{ label: 'Edit', onClick: () => startEdit(exp) }}
                  menu={[{ label: 'Delete', onClick: () => setDeleting(exp), danger: true }]}
                />
              ))}
            </div>
            <Card className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-100 text-left text-xs uppercase tracking-wide text-zinc-500">
                    <th className="px-4 py-3 font-semibold">Date</th>
                    <th className="px-4 py-3 font-semibold">Category</th>
                    <th className="px-4 py-3 font-semibold">Description</th>
                    <th className="px-4 py-3 font-semibold">Vendor</th>
                    <th className="px-4 py-3 text-right font-semibold">Amount</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((exp) => (
                    <tr key={exp.id} className="border-b border-zinc-50 transition-colors duration-150 last:border-0 hover:bg-zinc-50">
                      <td className="px-4 py-3 text-zinc-600">{fmtDate(exp.date)}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${CATEGORY_COLORS[exp.category]}`}>
                          {categoryLabel(exp.category)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-zinc-900">{exp.description}</td>
                      <td className="px-4 py-3 text-zinc-600">{exp.vendor || '-'}</td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums text-zinc-900">{fmtCurrency(exp.amount, exp.currency)}</td>
                      <td className="px-4 py-3">
                        <RowButtons actions={[
                          { label: 'Edit', onClick: () => startEdit(exp) },
                          { label: 'Delete', onClick: () => setDeleting(exp), danger: true },
                        ]} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </>
        )}

        <Fab label="New Expense" onClick={() => startEdit()} />

        {editing ? (
          <EditorPanel
            title={expenses.some((e) => e.id === editing.id) ? 'Edit Expense' : 'New Expense'}
            dirty={editor.dirty}
            onClose={editor.close}
            onSubmit={(e) => {
              e.preventDefault();
              void saveExpense(editing);
            }}
            saving={saving}
            saveLabel="Save Expense"
            summary={{ label: 'Amount', value: fmtCurrency(editing.amount, editing.currency) }}
            maxWidth="max-w-lg"
          >
            {formError ? (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{formError}</div>
            ) : null}
            <Card className="space-y-4 p-4 sm:p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Date">
                  {(id) => <input id={id} type="date" value={editing.date} onChange={(e) => setEditing({ ...editing, date: e.target.value })} className={inputClass} required />}
                </Field>
                <Field label="Category">
                  {(id) => (
                    <select id={id} value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value as ExpenseCategory })} className={inputClass}>
                      {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                    </select>
                  )}
                </Field>
              </div>
              <Field label="Description">
                {(id) => <input id={id} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className={inputClass} placeholder="What was this expense for?" required />}
              </Field>
              <Field label="Vendor (optional)">
                {(id) => <input id={id} value={editing.vendor} onChange={(e) => setEditing({ ...editing, vendor: e.target.value })} className={inputClass} placeholder="Supplier / vendor name" />}
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Amount">
                  {(id) => (
                    <input
                      id={id}
                      type="number"
                      min="0"
                      step="any"
                      inputMode="decimal"
                      value={amountDraft ?? String(editing.amount)}
                      onChange={(e) => {
                        setAmountDraft(e.target.value);
                        const n = parseFloat(e.target.value);
                        setEditing({ ...editing, amount: Number.isFinite(n) ? n : 0 });
                      }}
                      onBlur={() => setAmountDraft(undefined)}
                      className={`${inputClass} tabular-nums`}
                      required
                    />
                  )}
                </Field>
                <Field label="Currency">
                  {(id) => (
                    <select id={id} value={editing.currency} onChange={(e) => setEditing({ ...editing, currency: e.target.value })} className={inputClass}>
                      {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  )}
                </Field>
              </div>
              <Field label="Notes (optional)">
                {(id) => <textarea id={id} value={editing.notes || ''} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} rows={3} className={inputClass} placeholder="Additional notes…" />}
              </Field>
            </Card>
          </EditorPanel>
        ) : null}

        <ConfirmModal
          open={Boolean(deleting)}
          title="Delete this expense?"
          message={deleting ? `"${deleting.description}" will be permanently deleted.` : ''}
          onConfirm={() => void confirmDelete()}
          onCancel={() => setDeleting(null)}
        />
      </main>
    </AdminLayout>
  );
}
