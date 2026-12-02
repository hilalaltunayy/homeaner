/**
 * Satın alma (RevenueCat). Yalnızca iOS/Android'de, gerçek derlemede ve anahtar tanımlıysa çalışır;
 * web, demo ve Expo Go'da "kullanılamıyor" döner. appUserID = kovanın kimliği: bir ebeveynin aboneliği tüm kovanı kapsar.
 * Abonelik durumunun doğruluk kaynağı sunucudur (webhook → entitlements tablosu); SDK yalnızca satın alma penceresini açar.
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

import { isSupabaseConfigured } from '@/lib/supabase';

/** RevenueCat panelindeki yetki (entitlement) adı. */
export const ENTITLEMENT_ID = 'aile_plus';

const apiKey = Platform.select({
  ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
  android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
  default: undefined,
});

export type PurchaseSupport = 'ok' | 'web' | 'demo' | 'expo-go' | 'no-key';

export function purchaseSupport(): PurchaseSupport {
  if (Platform.OS === 'web') return 'web';
  if (!isSupabaseConfigured) return 'demo';
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return 'expo-go';
  if (!apiKey) return 'no-key';
  return 'ok';
}

export type Plan = { id: string; kind: 'monthly' | 'yearly'; price: string; pkg: unknown };

let configuredFor: string | null = null;

async function sdk() {
  return (await import('react-native-purchases')).default;
}

/** Kovan kimliğiyle kütüphaneyi hazırlar. Birden çok çağrı güvenlidir. */
export async function initPurchases(familyId: string): Promise<boolean> {
  if (purchaseSupport() !== 'ok') return false;
  const P = await sdk();
  if (configuredFor === null) P.configure({ apiKey: apiKey!, appUserID: familyId });
  else if (configuredFor !== familyId) await P.logIn(familyId);
  configuredFor = familyId;
  return true;
}

export async function resetPurchases(): Promise<void> {
  if (configuredFor === null) return;
  configuredFor = null;
  try {
    await (await sdk()).logOut();
  } catch {
    // Zaten anonimse hata verir; önemli değil
  }
}

/** Aylık ve yıllık paketler (RevenueCat panelindeki "current" teklif). */
export async function loadPlans(): Promise<Plan[]> {
  const P = await sdk();
  const offerings = await P.getOfferings();
  const pkgs = offerings.current?.availablePackages ?? [];
  const plans: Plan[] = [];
  for (const p of pkgs) {
    const kind = p.packageType === 'MONTHLY' ? 'monthly' : p.packageType === 'ANNUAL' ? 'yearly' : null;
    if (kind) plans.push({ id: p.identifier, kind, price: p.product.priceString, pkg: p });
  }
  return plans.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'monthly' ? -1 : 1));
}

/** 'purchased' | 'cancelled'. Başarısızlıkta E_PURCHASE_FAILED fırlatır. */
export async function buyPlan(plan: Plan): Promise<'purchased' | 'cancelled'> {
  const P = await sdk();
  try {
    await P.purchasePackage(plan.pkg as Parameters<typeof P.purchasePackage>[0]);
    return 'purchased';
  } catch (e) {
    if ((e as { userCancelled?: boolean }).userCancelled) return 'cancelled';
    throw new Error('E_PURCHASE_FAILED');
  }
}

/** Geri yükle: mağazadaki satın alımları bu hesaba bağlar. Aktif yetki bulunduysa true. */
export async function restorePurchases(): Promise<boolean> {
  const P = await sdk();
  try {
    const info = await P.restorePurchases();
    return Boolean(info.entitlements.active[ENTITLEMENT_ID]);
  } catch {
    throw new Error('E_PURCHASE_FAILED');
  }
}

export async function manageSubscription(): Promise<void> {
  await (await sdk()).showManageSubscriptions();
}
