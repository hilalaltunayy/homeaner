/**
 * Saf çeviri yardımcıları (React'e bağımlı değil; birim testlerde doğrudan kullanılır).
 */
import { dictionaries, type Lang, type StringKey } from './strings';

export function translate(lang: Lang, key: StringKey, params?: Record<string, string | number>) {
  let s: string = dictionaries[lang][key] ?? dictionaries.en[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

export const isStringKey = (k: string): k is StringKey => k in dictionaries.tr;

/**
 * Sunucudan, Supabase girişinden ya da ağdan gelen ham hatayı çevrilebilir bir anahtara indirger.
 * Kullanıcı hiçbir zaman ham İngilizce teknik mesaj görmez; tanınmayan hata "errorGeneric" olur.
 */
export function errorKey(e: unknown): StringKey {
  const msg = e instanceof Error ? e.message : typeof e === 'string' ? e : String((e as { message?: unknown })?.message ?? e ?? '');
  const code = msg.match(/E_[A-Z_]+/)?.[0];
  if (code && isStringKey(code)) return code;
  if (isStringKey(msg)) return msg;

  const rules: [RegExp, StringKey][] = [
    [/invalid login credentials/i, 'E_AUTH_INVALID'],
    [/user already registered|already been registered/i, 'E_AUTH_EXISTS'],
    [/email not confirmed/i, 'E_AUTH_NOT_CONFIRMED'],
    [/rate limit|too many requests|over_email_send_rate_limit/i, 'E_AUTH_RATE_LIMIT'],
    [/password should be at least|weak password|weak_password/i, 'E_AUTH_WEAK_PASSWORD'],
    [/unable to validate email|invalid email|email address .* is invalid|email_address_invalid/i, 'E_AUTH_EMAIL_INVALID'],
    [/edge function|FunctionsFetchError|FunctionsRelayError/i, 'E_VIZ_OFFLINE'],
    [/failed to fetch|network request failed|networkerror|load failed|fetch failed/i, 'E_NETWORK'],
    [/JWT expired|not authenticated|auth session missing/i, 'E_NOT_SIGNED_IN'],
  ];
  for (const [re, key] of rules) if (re.test(msg)) return key;
  return 'errorGeneric';
}
