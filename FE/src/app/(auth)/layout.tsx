import { Suspense, type ReactNode } from 'react';
import { AuthBrandingPanel } from '../../components/auth/AuthBranding';
import '../../components/auth/auth-portal.css';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <main className="auth-shell">
    <div className="auth-container" data-glass="auth-portal">
      <AuthBrandingPanel />
      <div className="auth-form-panel"><Suspense fallback={<p role="status">Đang tải…</p>}>{children}</Suspense></div>
    </div>
  </main>;
}
