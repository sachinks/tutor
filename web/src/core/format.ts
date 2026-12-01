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
