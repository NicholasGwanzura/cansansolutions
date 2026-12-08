const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Format a date as "1 Dec 2026". Accepts 'YYYY-MM-DD', ISO timestamps or Date.
 * Plain dates are treated as local calendar dates (no UTC shift).
 */
export function formatDate(value?: string | Date | null): string {
  if (!value) return '';
  let y: number;
  let m: number;
  let d: number;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '';
    y = value.getFullYear();
    m = value.getMonth();
    d = value.getDate();
  } else {
    const plain = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    if (plain) {
      y = Number(plain[1]);
      m = Number(plain[2]) - 1;
      d = Number(plain[3]);
    } else {
      const parsed = new Date(value);
      if (Number.isNaN(parsed.getTime())) return value;
      y = parsed.getFullYear();
      m = parsed.getMonth();
      d = parsed.getDate();
    }
  }
  if (m < 0 || m > 11) return String(value);
  return `${d} ${MONTHS[m]} ${y}`;
}
