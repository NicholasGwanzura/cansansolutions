import type { Viewport } from 'next';

// Admin-only viewport: lets the Android app / mobile browsers draw edge to
// edge (safe-area insets are handled in the admin UI) with a white status bar.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#ffffff',
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return children;
}
