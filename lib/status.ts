const LABEL: Record<string, string> = {
  pending_payment: "Menunggu Pembayaran",
  awaiting_verification: "Menunggu Verifikasi",
  confirmed: "Terkonfirmasi",
  in_production: "Diproduksi",
  ready: "Siap Diambil",
  completed: "Selesai",
  expired: "Kedaluwarsa",
  cancelled: "Dibatalkan",
}; 

// Pesanan yang dibatalkan karena bukti bayarnya ditolak tampil sebagai "Ditolak"
export function statusLabel(status: string, proofRejected = false) {
  if (status === "cancelled" && proofRejected) return "Ditolak";
  return LABEL[status] ?? status;
}
