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
  return formatDisplayMoney(v, currency, rate);
}
/** Symbol/code shown inside pill fields for a currency (PKR, ₹, €, $…). */
export function currencySymbol(currency = "USD"): string {
  const code = String(currency || "USD").trim().toUpperCase() || "USD";
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency: code })
      .formatToParts(1).find((p) => p.type === "currency")?.value || code;
  } catch { return code; }
}
/**
 * Display formatter: the stored amount is always USD; when a display
 * currency + live rate are selected the amount is converted and shown in
 * that currency only (PKR 2,800.00 / ₹840.00), never as $. USD keeps the
 * compact $x.xxxx style used for small per-1000 rates. Converted amounts
 * always show exactly 2 decimals (PKR 276.00, never 276.00272). A missing/invalid
 * rate falls back to honest USD instead of a wrong converted number.
 */
export function formatDisplayMoney(
  v: string | number | null | undefined, currency = "USD", rate = 1,
): string {
  const code = String(currency || "USD").trim().toUpperCase() || "USD";
  const usd = Number(v ?? 0);
  const safeRate = Number(rate);
  if (code === "USD" || !Number.isFinite(safeRate) || safeRate <= 0) {
    const sign = usd < 0 ? "-" : "";
    return `${sign}$${Math.abs(usd).toFixed(4).replace(/0+$/, "").replace(/\.$/, ".00")}`;
  }
  const converted = usd * safeRate;
  try {
    return new Intl.NumberFormat("en", {
      style: "currency", currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(converted).replace(/\u00a0/g, " ");
  } catch { return `${code} ${converted.toFixed(2)}`; }
}
/** Convert an amount typed in the display currency back to USD for storage. */
export function displayToUsd(amountInDisplay: number, currency = "USD", rate = 1): number {
  const code = String(currency || "USD").trim().toUpperCase() || "USD";
  const safeRate = Number(rate);
  if (code === "USD" || !Number.isFinite(safeRate) || safeRate <= 0) return amountInDisplay;
  return Math.round((amountInDisplay / safeRate) * 1_000_000) / 1_000_000;
}
// charge for qty at rate per 1000, rounded up to micro so tenant never undercharges
export function chargeFor(ratePer1000: string, qty: number): string {
  const rate = toMicro(ratePer1000);
  const total = rate * BigInt(qty);
  const micro = (total + 999n) / 1000n;
  return fromMicro(micro);
}
