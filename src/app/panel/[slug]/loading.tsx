export default function Loading() {
  return (
    <main className="pf6-boot" aria-live="polite" aria-label="Loading PanelForge panel">
      <div className="pf6-boot-ring" aria-hidden>
        <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m12 2 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5" /><path d="m3 17 9 5 9-5" />
        </svg>
      </div>
      <p className="pf6-boot-name">PanelForge</p>
      <p className="pf6-boot-sub">Loading your panel…</p>
      <div className="pf6-boot-skeleton" aria-hidden>
        <span className="pf6-skel pf6-skel-title" />
        <span className="pf6-skel pf6-skel-line" />
        <span className="pf6-skel pf6-skel-line pf6-skel-short" />
        <span className="pf6-skel pf6-skel-btn" />
      </div>
    </main>
  );
}
