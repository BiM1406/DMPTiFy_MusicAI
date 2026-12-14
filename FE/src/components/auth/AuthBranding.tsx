/** Decorative equalizer with independent CSS timing on each bar. */
export function AnimatedSoundWave() {
  return (
    <svg className="auth-wave" aria-hidden="true" viewBox="0 0 28 24" fill="currentColor">
      <rect x="1" y="9" width="3" height="6" rx="1.5" />
      <rect x="7" y="5" width="3" height="14" rx="1.5" />
      <rect x="13" y="1" width="3" height="22" rx="1.5" />
      <rect x="19" y="4" width="3" height="16" rx="1.5" />
      <rect x="25" y="8" width="3" height="8" rx="1.5" />
    </svg>
  );
}

export function AuthLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className={compact ? 'auth-mobile-logo auth-logo' : 'auth-logo'}>
      <AnimatedSoundWave />
      DMPTiFy
    </span>
  );
}

function AnimatedVinyl() {
  return (
    <div className="auth-record" aria-hidden="true">
      <div className="auth-vinyl-glow" />
      <div className="auth-vinyl-disc" />
      <div className="auth-vinyl-center"><AnimatedSoundWave /></div>
    </div>
  );
}

export function AuthBrandingPanel() {
  return (
    <aside className="auth-brand" aria-label="DMPTiFy">
      <AuthLogo />
      <AnimatedVinyl />
      <p>Âm nhạc cho từng tâm trạng.</p>
    </aside>
  );
}
