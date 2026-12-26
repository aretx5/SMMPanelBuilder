export default function Loading() {
  return (
    <main className="boot" aria-live="polite" aria-label="Loading PanelForge">
      <div className="boot-mark" aria-hidden><span /><span /><span /></div>
      <p className="boot-name">PanelForge</p>
      <p className="boot-sub">Loading your panel…</p>
      <div className="boot-bar" aria-hidden><i /></div>
    </main>
  );
}
