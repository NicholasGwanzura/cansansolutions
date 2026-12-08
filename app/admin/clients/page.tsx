'use client';

import { useState, useEffect, useCallback } from 'react';
import type { Client } from '@/lib/types';
import { adminFetch, errorMessage, loadList, responseError } from '@/lib/admin-api';
import { downloadCsv } from '@/lib/csv-export';
import AdminLayout from '../components/AdminLayout';
import ConfirmModal from '../components/ConfirmModal';
import EditorPanel from '../components/EditorPanel';
import { useEditor } from '../components/useEditor';
import {
  Button,
  Card,
  EmptyState,
  Fab,
  Field,
  inputClass,
  ListSkeleton,
  Notice,
  PageHeader,
  StatCard,
} from '../components/ui';

function getInitials(name: string) {
  return name.charAt(0).toUpperCase() || '?';
}

function getAvatarColor(name: string) {
  const colors = [
    'bg-red-500', 'bg-blue-500', 'bg-green-500', 'bg-purple-500',
    'bg-orange-500', 'bg-teal-500', 'bg-pink-500', 'bg-indigo-500',
    'bg-cyan-500', 'bg-amber-500',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

function emptyClient(): Client {
  return {
    id: '',
    name: '',
    company: '',
    email: '',
    phone: '',
    address: '',
    notes: '',
  };
}

export default function ClientsAdmin() {
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const editor = useEditor<Client>();
  const { value: editing, update: setEditing } = editor;
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const dismissMessage = useCallback(() => setMessage(''), []);
  const [search, setSearch] = useState('');
  const [deleting, setDeleting] = useState<Client | null>(null);

  const fetchClients = useCallback(async () => {
    try {
      setClients(await loadList<Client>('/api/admin/clients', 'clients'));
    } catch (error) {
      setMessage(errorMessage(error, "Couldn't load clients."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchClients();
  }, [fetchClients]);

  const saveClient = async (client: Client) => {
    if (!client.name.trim()) {
      setFormError('Add a name.');
      return;
    }
    setFormError('');
    setSaving(true);
    try {
      const isNew = !clients.some((c) => c.id === client.id);
      const res = await adminFetch(isNew ? '/api/admin/clients' : `/api/admin/clients/${client.id}`, {
        method: isNew ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(client),
      });
      if (!res.ok) {
        setFormError(await responseError(res, "Couldn't save the client. Please try again."));
        return;
      }
      setMessage(isNew ? 'Client created' : 'Client updated');
      editor.close();
      void fetchClients();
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
      const res = await adminFetch(`/api/admin/clients/${target.id}`, { method: 'DELETE' });
      if (!res.ok) {
        setMessage(await responseError(res, "Couldn't delete the client."));
        return;
      }
      setMessage('Client deleted');
      void fetchClients();
    } catch (error) {
      setMessage(errorMessage(error, "Couldn't delete the client."));
    }
  };

  const startEdit = (client?: Client) => {
    setFormError('');
    editor.open(client ? { ...client } : { ...emptyClient(), id: `client-${Date.now()}` });
  };

  const now = new Date();
  const withCompany = clients.filter((c) => c.company && c.company.trim() !== '').length;
  const thisMonth = clients.filter((c) => {
    if (!c.createdAt) return false;
    const d = new Date(c.createdAt);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).length;

  const q = search.toLowerCase();
  const filtered = q
    ? clients.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.company || '').toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q),
      )
    : clients;

  return (
    <AdminLayout>
      <main className="px-4 py-6 pb-24 sm:px-6 sm:pb-6 lg:px-8">
        <Notice message={message} onDismiss={dismissMessage} />

        <PageHeader
          title="Clients"
          actions={
            <>
              <Button
                variant="secondary"
                disabled={clients.length === 0}
                onClick={() =>
                  downloadCsv(
                    `clients-${new Date().toISOString().slice(0, 10)}.csv`,
                    [
                      { header: 'Name', get: (c: Client) => c.name },
                      { header: 'Company', get: (c: Client) => c.company || '' },
                      { header: 'Email', get: (c: Client) => c.email },
                      { header: 'Phone', get: (c: Client) => c.phone },
                      { header: 'Address', get: (c: Client) => c.address },
                      { header: 'Notes', get: (c: Client) => c.notes || '' },
                    ],
                    clients,
                  )
                }
              >
                Export CSV
              </Button>
              <Button variant="accent" onClick={() => startEdit()} className="hidden sm:inline-flex">
                + New Client
              </Button>
            </>
          }
        />

        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          <StatCard label="Total clients">{clients.length}</StatCard>
          <StatCard label="With company">{withCompany}</StatCard>
          <StatCard label="Recently added" hint="this month">{thisMonth}</StatCard>
        </div>

        <div className="mb-6">
          <input
            aria-label="Search clients"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, company, or email…"
            className={`${inputClass} sm:max-w-md`}
          />
        </div>

        {loading ? (
          <ListSkeleton />
        ) : filtered.length === 0 && !search ? (
          <EmptyState
            title="No clients yet"
            description="Add your first client to reuse their details on documents."
            action={<Button variant="accent" onClick={() => startEdit()}>Add first client</Button>}
          />
        ) : filtered.length === 0 ? (
          <EmptyState title={`No clients matching "${search}"`} />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 sm:gap-4">
            {filtered.map((c) => (
              <Card key={c.id} className="p-4">
                <div className="flex items-start gap-3">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${getAvatarColor(c.name)}`}>
                    {getInitials(c.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-zinc-900">{c.name}</p>
                    {c.company && <p className="truncate text-sm text-zinc-600">{c.company}</p>}
                    {c.email && <p className="truncate text-sm text-zinc-600">{c.email}</p>}
                    {c.phone && <p className="text-sm text-zinc-600">{c.phone}</p>}
                    {c.address && <p className="mt-1 truncate text-xs text-zinc-500">{c.address}</p>}
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => startEdit(c)} className="flex-1">Edit</Button>
                  <Button variant="danger" size="sm" onClick={() => setDeleting(c)} className="flex-1">Delete</Button>
                </div>
              </Card>
            ))}
          </div>
        )}

        <Fab label="New Client" onClick={() => startEdit()} />

        {editing ? (
          <EditorPanel
            title={clients.some((c) => c.id === editing.id) ? 'Edit Client' : 'New Client'}
            dirty={editor.dirty}
            onClose={editor.close}
            onSubmit={(e) => {
              e.preventDefault();
              void saveClient(editing);
            }}
            saving={saving}
            saveLabel="Save Client"
            maxWidth="max-w-md"
          >
            {formError ? (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{formError}</div>
            ) : null}
            <Card className="space-y-4 p-4 sm:p-5">
              <Field label="Name *">
                {(id) => <input id={id} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className={inputClass} required />}
              </Field>
              <Field label="Company">
                {(id) => <input id={id} value={editing.company || ''} onChange={(e) => setEditing({ ...editing, company: e.target.value })} className={inputClass} />}
              </Field>
              <Field label="Email">
                {(id) => <input id={id} type="email" inputMode="email" value={editing.email} onChange={(e) => setEditing({ ...editing, email: e.target.value })} className={inputClass} />}
              </Field>
              <Field label="Phone">
                {(id) => <input id={id} type="tel" value={editing.phone} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} className={inputClass} />}
              </Field>
              <Field label="Address">
                {(id) => <textarea id={id} value={editing.address} onChange={(e) => setEditing({ ...editing, address: e.target.value })} rows={2} className={inputClass} />}
              </Field>
              <Field label="Notes">
                {(id) => <textarea id={id} value={editing.notes || ''} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} rows={3} className={inputClass} placeholder="Internal notes…" />}
              </Field>
            </Card>
          </EditorPanel>
        ) : null}

        <ConfirmModal
          open={Boolean(deleting)}
          title="Delete this client?"
          message={deleting ? `${deleting.name} will be permanently deleted. Existing documents keep their copy of the details.` : ''}
          onConfirm={() => void confirmDelete()}
          onCancel={() => setDeleting(null)}
        />
      </main>
    </AdminLayout>
  );
}
