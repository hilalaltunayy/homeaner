/** Şifre yenileme e-postasındaki bağlantıdan oturum anahtarlarını çıkarır (#access_token=...&refresh_token=...&type=recovery). */
export function parseRecoveryLink(url: string | null | undefined): { accessToken: string; refreshToken: string } | null {
  if (!url) return null;
  const at = url.indexOf('#');
  const q = url.indexOf('?');
  const raw = at >= 0 ? url.slice(at + 1) : q >= 0 ? url.slice(q + 1) : '';
  const params = new URLSearchParams(raw);
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (!accessToken || !refreshToken) return null;
  if (params.get('type') && params.get('type') !== 'recovery') return null;
  return { accessToken, refreshToken };
}
