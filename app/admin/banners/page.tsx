'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import type { Banner } from '@/lib/types';
import AdminLayout from '../components/AdminLayout';
import { Notice } from '../components/ui';
import ConfirmModal from '../components/ConfirmModal';
import { useEditor } from '../components/useEditor';
import { useDiscardGuard } from '../components/useDiscardGuard';
import { Icon } from '@/components/icons';

const EMPTY_BANNER: Banner = {
  id: '',
  name: '',
  image: '',
  title: '',
  subtitle: '',
  badge: 'New Arrivals',
  buttonText: 'Shop Now',
  buttonLink: '/products',
  active: true,
  position: 'homepage-hero',
  createdAt: undefined,
};

// Image Upload Component
function ImageUpload({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPreview(value);
  }, [value]);

  const handleFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file');
      return;
    }
    
    setUploading(true);
    
    try {
      const formData = new FormData();
      formData.append('image', file);
      
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        body: formData,
      });
      
      if (res.ok) {
        const data = await res.json();
        onChange(data.url);
        setPreview(data.url);
      } else {
        alert('Upload failed');
      }
    } catch {
      alert('Upload error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-zinc-500 mb-1">Banner Image</label>
      
      {preview ? (
        <div className="relative rounded-lg border border-zinc-200 overflow-hidden">
          <img src={preview} alt="Preview" className="w-full h-32 object-cover" />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="absolute inset-0 bg-black/50 flex items-center justify-center text-white text-sm font-medium opacity-0 hover:opacity-100 transition"
          >
            Change Image
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="w-full h-32 rounded-lg border-2 border-dashed border-zinc-300 flex flex-col items-center justify-center gap-2 text-zinc-500 hover:border-red-300 hover:text-red-600 transition disabled:opacity-50"
        >
          {uploading ? (
            <>
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-400 border-t-transparent" />
              <span className="text-xs">Uploading...</span>
            </>
          ) : (
            <>
              <svg width="24" height="24" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 16.5V9.75m0 0 3 3m-3-3-3 3M6.75 19.5a4.5 4.5 0 0 1-1.41-8.775 5.25 5.25 0 0 1 10.233-2.33 3 3 0 0 1 3.758 3.848A3.752 3.752 0 0 1 18 19.5H6.75Z" />
              </svg>
              <span className="text-xs font-medium">Click to upload image</span>
            </>
          )}
        </button>
      )}
      
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
        }}
      />
      
      {value && (
        <p className="text-[10px] text-zinc-400 truncate">{value}</p>
      )}
    </div>
  );
}

export default function BannersAdmin() {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [loading, setLoading] = useState(true);
  const editor = useEditor<Banner>();
  const { value: editing, update: setEditing } = editor;
  const { requestClose, discardModal } = useDiscardGuard(Boolean(editing), editor.dirty, editor.close);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const dismissMessage = useCallback(() => setMessage(''), []);

  useEffect(() => {
    fetchBanners();
  }, []);

  const fetchBanners = async () => {
    try {
      const res = await fetch('/api/admin/banners');
      if (res.ok) {
        const data = await res.json();
        setBanners(data);
      } else {
        setMessage(res.status === 401 ? 'Session expired, sign in again' : "Couldn't load banners.");
      }
    } catch {
      setMessage("Couldn't load banners. Check your connection.");
    } finally {
      setLoading(false);
    }
  };

  const saveBanner = async (banner: Banner) => {
    setSaving(true);
    try {
      const isNew = !banner.id || !banners.find(b => b.id === banner.id);
      const res = await fetch('/api/admin/banners', {
        method: isNew ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(banner),
      });
      
      if (res.ok) {
        setMessage(isNew ? 'Banner created' : 'Banner updated');
        editor.close();
        fetchBanners();
      } else {
        setMessage('Failed to save');
      }
    } catch {
      setMessage('Error saving');
    } finally {
      setSaving(false);
    }
  };

  const runDeleteBanner = async (id: string) => {
    
    try {
      const res = await fetch('/api/admin/banners', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      
      if (res.ok) {
        setMessage('Banner deleted');
        fetchBanners();
      } else {
        setMessage(res.status === 401 ? 'Session expired, sign in again' : "Couldn't delete the banner.");
      }
    } catch {
      setMessage('Error deleting');
    }
  };

  const deleteBanner = (id: string) => setPendingDelete(id);

  const handleLogout = async () => {
    await fetch('/api/admin/auth', { method: 'DELETE' });
    window.location.reload();
  };

  return (
    <AdminLayout onLogout={handleLogout}>
      <main className="px-4 py-6 sm:px-6 lg:px-8">
        <Notice message={message} onDismiss={dismissMessage} />

        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">Homepage Banners</h1>
          <button
            onClick={() => editor.open({ ...EMPTY_BANNER, id: `banner-${Date.now()}` })}
            className="flex items-center gap-1.5 rounded-button bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700"
          >
            <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            Add Banner
          </button>
        </div>

        {/* Banner List */}
        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-red-600 border-t-transparent" />
          </div>
        ) : banners.length === 0 ? (
          <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center">
            <p className="text-zinc-500">No banners yet. Create your first banner.</p>
          </div>
        ) : (
          <div className="grid gap-4">
            {banners.map((banner) => (
              <div key={banner.id} className="rounded-xl border border-zinc-200 bg-white p-4">
                <div className="flex items-start gap-4">
                  <div className="h-20 w-32 shrink-0 rounded-lg border border-zinc-100 bg-zinc-50 overflow-hidden">
                    {banner.image ? (
                      <img src={banner.image} alt={banner.name} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-zinc-400">No image</div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-zinc-900">{banner.name}</h3>
                      {!banner.active && (
                        <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-500">Inactive</span>
                      )}
                    </div>
                    <p className="text-sm text-zinc-600 line-clamp-1">{banner.title}</p>
                    <p className="text-xs text-zinc-400">{banner.buttonText} → {banner.buttonLink}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => editor.open(banner)}
                      className="rounded-button border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-50"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => deleteBanner(banner.id)}
                      className="rounded-button border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-100"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Edit Modal */}
        {editing && (
          <div className="fixed inset-0 z-50 flex">
            <div className="flex-1 bg-black/40 backdrop-blur-sm" onClick={requestClose} />
            <div role="dialog" aria-modal="true" aria-label="Editor" className="h-[100dvh] w-full max-w-md bg-white flex flex-col shadow-2xl">
              <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
                <h2 className="font-heading text-sm font-bold text-zinc-900">
                  {editing.id && banners.find(b => b.id === editing.id) ? 'Edit Banner' : 'New Banner'}
                </h2>
                <button aria-label="Close" onClick={requestClose} className="-mr-2 inline-flex h-11 w-11 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700"><Icon name="xMark" className="h-5 w-5" /></button>
              </div>
              
              <form 
                onSubmit={(e) => {
                  e.preventDefault();
                  saveBanner(editing);
                }}
                className="flex-1 overflow-y-auto p-5 space-y-4"
              >
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 mb-1">Banner Name</label>
                  <input
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm"
                    placeholder="Homepage Hero"
                    required
                  />
                </div>
                
                {/* Image Upload with auto-fill */}
                <ImageUpload 
                  value={editing.image} 
                  onChange={(url) => setEditing({ ...editing, image: url })} 
                />

                <div>
                  <label className="block text-xs font-semibold text-zinc-500 mb-1">Badge Text</label>
                  <input
                    value={editing.badge}
                    onChange={(e) => setEditing({ ...editing, badge: e.target.value })}
                    className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm"
                    placeholder="New Arrivals"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-500 mb-1">Title</label>
                  <input
                    value={editing.title}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm"
                    placeholder="Premium Tech Collection"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-500 mb-1">Subtitle</label>
                  <textarea
                    value={editing.subtitle}
                    onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })}
                    rows={2}
                    className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm"
                    placeholder="Discover our latest range..."
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-500 mb-1">Button Text</label>
                    <input
                      value={editing.buttonText}
                      onChange={(e) => setEditing({ ...editing, buttonText: e.target.value })}
                      className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm"
                      placeholder="Shop Now"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-500 mb-1">Button Link</label>
                    <input
                      value={editing.buttonLink}
                      onChange={(e) => setEditing({ ...editing, buttonLink: e.target.value })}
                      className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm"
                      placeholder="/products"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editing.active}
                    onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                    className="rounded border-zinc-300"
                  />
                  <span className="text-sm text-zinc-700">Active (Visible on Site)</span>
                </label>

                <div className="sticky bottom-0 -mx-5 -mb-5 flex gap-2 border-t border-zinc-200 bg-white px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                  <button
                    type="button"
                    onClick={requestClose}
                    className="flex-1 rounded-lg border border-zinc-200 py-2.5 text-sm font-semibold text-zinc-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 rounded-lg bg-red-600 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    {saving ? 'Saving…' : 'Save Banner'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {discardModal}
        <ConfirmModal
          open={pendingDelete !== null}
          title="Delete this banner?"
          message="The banner will be removed from the storefront."
          onConfirm={() => {
            const id = pendingDelete;
            setPendingDelete(null);
            if (id) void runDeleteBanner(id);
          }}
          onCancel={() => setPendingDelete(null)}
        />
      </main>
    </AdminLayout>
  );
}
