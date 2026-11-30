/** Semua teks UI Tetra Mingle (Bahasa Indonesia, satu file per app). */
export const copy = {
  brand: "Mingle",
  steps: ["Akun", "Acara", "Kamera"],
  pair: {
    title: "Sambungkan ke akun Tetra",
    lead: "Supaya acara dari admin bisa diunduh dan foto masuk ke galeri tamu. Cukup sekali per tablet.",
    ask: [
      "Minta admin membuka booth.tetraphoto.com/admin, lalu Booth, lalu Tambah booth, pilih Tablet Mingle.",
      "Admin mengetik nama tablet, misalnya Mingle 2. Layarnya menampilkan 6 angka.",
      "Ketik 6 angka itu di samping.",
    ],
    padTitle: "Kode dari admin",
    padHint: "Berlaku 10 menit",
    del: "Hapus",
    ok: "OK",
    busy: "…",
    errors: {
      invalid_code: "Kode salah atau sudah kedaluwarsa. Minta admin membuat kode baru.",
      rate_limited: "Terlalu banyak percobaan. Tunggu 10 menit, lalu coba lagi.",
      offline: "Tablet belum tersambung internet. Sambungkan Wi-Fi dulu.",
      other: "Server sedang bermasalah. Coba lagi sebentar.",
    } as Record<string, string>,
  },
  events: {
    title: "Pilih acara",
    count: (n: number) => `${n} acara untuk tablet ini`,
    empty: (device: string) =>
      `Belum ada acara untuk ${device}. Minta admin membuka acara, lalu centang tablet ini di bagian “Tampil di booth”.`,
    ready: "Siap, tersimpan di tablet",
    downloading: "Mengunduh frame",
    missing: "Diunduh saat ada internet",
    failed: "Gagal mengunduh. Muat ulang untuk coba lagi.",
    reload: "Muat ulang",
    offline: "Acara yang sudah tersimpan tetap jalan tanpa internet.",
    use: "Pakai acara ini",
    detail: (date: string) => `${date}. Contoh hasil cetak acara ini`,
    detailNoDate: "Contoh hasil cetak acara ini",
    previewWait: "Menyiapkan contoh cetak…",
  },
  next: {
    title: "Sambungkan kamera",
    soon: "Layar kamera dibangun di MG3. Acara aktif sudah tersimpan di tablet.",
    back: "Ganti acara",
  },
};
