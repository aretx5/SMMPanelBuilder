export default function Loading() {
  return (
    <main className="boot" aria-live="polite" aria-label="Loading PanelForge">
      <span className="boot-ring" aria-hidden />
      <p className="boot-name">PanelForge</p>
      <p className="boot-sub">Loading your panel…</p>
      <div className="boot-bar" aria-hidden><i /></div>
    </main>
  );
}
