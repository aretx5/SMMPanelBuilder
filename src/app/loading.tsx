export default function Loading() {
  return (
    <main className="wrap section" aria-hidden>
      <div className="pf-skeleton-page">
        <span className="skeleton pf-skel-title" />
        <span className="skeleton pf-skel-line" />
        <div className="pf-skel-grid">
          <span className="skeleton pf-skel-card" /><span className="skeleton pf-skel-card" />
          <span className="skeleton pf-skel-card" /><span className="skeleton pf-skel-card" />
        </div>
        <span className="skeleton pf-skel-row" /><span className="skeleton pf-skel-row" />
        <span className="skeleton pf-skel-row" /><span className="skeleton pf-skel-row" />
      </div>
    </main>
  );
}
