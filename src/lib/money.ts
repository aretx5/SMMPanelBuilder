// Money is USD stored as numeric(18,6). All arithmetic in integer micro-units.
export function toMicro(v: string | number): bigint {
  const s = String(v).trim();
  const neg = s.startsWith("-");
  const [whole, frac = ""] = s.replace("-", "").split(".");
  const micro = BigInt(whole || "0") * 1_000_000n + BigInt((frac + "000000").slice(0, 6) || "0");
  return neg ? -micro : micro;
}
export function fromMicro(m: bigint): string {
  const neg = m < 0n; const a = neg ? -m : m;
  return `${neg ? "-" : ""}${a / 1_000_000n}.${String(a % 1_000_000n).padStart(6, "0")}`;
}
export function fmt(v: string | number | null | undefined, currency = "USD", rate = 1): string {
  const n = Number(v ?? 0) * rate;
  try { return new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: currency === "USD" ? 4 : 2 }).format(n); }
  catch { return `${currency} ${n.toFixed(2)}`; }
}
// charge for qty at rate per 1000, rounded up to micro so tenant never undercharges
export function chargeFor(ratePer1000: string, qty: number): string {
  const rate = toMicro(ratePer1000);
  const total = rate * BigInt(qty);
  const micro = (total + 999n) / 1000n;
  return fromMicro(micro);
}
