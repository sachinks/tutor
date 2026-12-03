const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const wholeRupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

/** Money is stored in paise (M3). Whole rupees show without decimals: ₹1,499, ₹49.50. */
export function formatRupees(paise: number): string {
  return (paise % 100 === 0 ? wholeRupees : rupees).format(paise / 100);
}

/** "1 day", "3 days". */
export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/** "3 Dec", in IST (the server's TIME_ZONE): a quiz at 1 a.m. in Kolkata belongs to that day. */
export function formatDay(iso: string): string {
  return day.format(new Date(iso));
}

const date = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** "3 Dec 2026", in IST: for receipts and anything that must name the year. */
export function formatDate(iso: string): string {
  return date.format(new Date(iso));
}
