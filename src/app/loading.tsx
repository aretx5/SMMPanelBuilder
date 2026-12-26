export default function Loading() {
  return (
    <main className="pf6-boot" aria-live="polite">
      <span className="pf-dot-loader pf-dot-loader-lg" aria-hidden><i /><i /><i /><i /><i /><i /><i /><i /></span>
      <p className="pf6-boot-sub">Processing Request</p>
    </main>
  );
}
