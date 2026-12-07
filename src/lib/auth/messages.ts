// Reader-facing copy for the Sign in with Vercel callback failures.
export const AUTH_ERROR_MESSAGES: Record<string, string> = {
  origin: "Domain ini belum diizinkan untuk login. Hubungi administrator.",
  denied: "Login dibatalkan di halaman Vercel.",
  state: "Sesi login kedaluwarsa. Silakan coba lagi.",
  nonce: "Verifikasi login gagal. Silakan coba lagi.",
  oauth: "Gagal menghubungi Vercel. Coba beberapa saat lagi.",
  not_invited: "Email ini belum terdaftar. Minta administrator menambahkan akun Anda.",
  identity_mismatch: "Email ini sudah tertaut ke akun Vercel lain.",
  inactive: "Akun ini sedang dinonaktifkan.",
  forbidden: "Akun ini tidak punya akses ke panel redaksi.",
  unavailable: "Login Vercel belum dikonfigurasi.",
};

export function authErrorMessage(code: string | undefined | null) {
  if (!code) return null;
  return AUTH_ERROR_MESSAGES[code] ?? AUTH_ERROR_MESSAGES.oauth;
}
