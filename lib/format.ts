const TZ = "Asia/Jakarta";

export const rupiah = (n: number) =>
  "Rp " + new Intl.NumberFormat("id-ID").format(n);

export function formatDateTime(iso: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: TZ,
  }).format(new Date(iso));
}

export function formatDate(value: string) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(value + "T00:00:00+07:00")
    : new Date(value);
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: TZ }).format(d);
}