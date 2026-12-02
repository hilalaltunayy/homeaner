/**
 * Aile+ aboneliği: durum, paketler (RevenueCat), satın alma, geri yükleme. Yalnızca ebeveyn görür.
 * Fiyatlar mağazadan gelir (ülkenin parasıyla). Abonelik koşulları ve gizlilik bağlantıları Apple için zorunludur.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { getLocales } from 'expo-localization';
import { useCallback, useEffect, useRef, useState } from 'react';

import { LegalLinks } from '@/components/legal-links';
import { TopBar } from '@/components/top-bar';
import { Button, Card, ErrorText, Pill, Row, Screen, T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { currencyFor, formatPrice, LIST_PRICES, PLAN_LIMITS, yearlySaving } from '@/lib/plan';
import { buyPlan, initPurchases, loadPlans, manageSubscription, purchaseSupport, restorePurchases, type Plan } from '@/lib/purchases';
import { repo, useQuery } from '@/lib/repo';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

export default function AilePlus() {
  const c = useTheme();
  const { t, tError, locale } = useT();
  const { family, isParent, isChildDevice } = useSession();
  const fid = family!.id;
  const support = purchaseSupport();
  const { data: ent, reload } = useQuery(() => repo.entitlement(fid), [fid]);
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const allowed = isParent && !isChildDevice;
  // 1) Cihazın bölgesi (her yerde)  2) App Store hesabının ülkesi (gerçek telefonda, RevenueCat fiyatı)
  const currency = currencyFor(getLocales()[0] ?? {});

  useEffect(() => {
    if (!allowed || support !== 'ok') return;
    let alive = true;
    initPurchases(fid)
      .then(() => loadPlans())
      .then((p) => alive && setPlans(p))
      .catch(() => alive && setPlans([]));
    return () => {
      alive = false;
    };
  }, [fid, allowed, support]);

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
  }, []);

  /** Satın alma sonrası webhook'un durumu yazmasını bekler (en çok ~40 sn). */
  const waitForServer = useCallback(() => {
    setPending(true);
    let tries = 0;
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(async () => {
      tries += 1;
      const e = await repo.entitlement(fid).catch(() => null);
      if (e?.active || tries >= 20) {
        if (timer.current) clearInterval(timer.current);
        setPending(false);
        reload();
      }
    }, 2000);
  }, [fid, reload]);

  async function buy(plan: Plan) {
    setError(null);
    setInfo(null);
    setBusy(plan.id);
    try {
      if ((await buyPlan(plan)) === 'purchased') waitForServer();
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(null);
    }
  }

  async function restore() {
    setError(null);
    setInfo(null);
    setBusy('restore');
    try {
      const found = await restorePurchases();
      setInfo(found ? t('paywallRestored') : t('paywallNothingToRestore'));
      if (found) waitForServer();
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(null);
    }
  }

  if (!allowed) {
    return (
      <Screen>
        <TopBar title={t('paywallTitle')} />
        <T color="textMuted">{t('paywallParentOnly')}</T>
      </Screen>
    );
  }

  const features = [
    t('paywallFeatureViz', { n: PLAN_LIMITS.plus.photo, free: PLAN_LIMITS.free.photo }),
    t('paywallFeatureChat', { n: PLAN_LIMITS.plus.messages, free: PLAN_LIMITS.free.messages }),
    t('paywallFeatureOne'),
  ];
  const unavailable: Record<string, string> = { web: 'paywallWeb', demo: 'paywallDemo', 'expo-go': 'paywallUnavailable', 'no-key': 'paywallUnavailable' };

  return (
    <Screen>
      <TopBar title={t('paywallTitle')} />
      <Card tone="honey" style={{ gap: 8 }}>
        <Row>
          <Ionicons name="star" size={22} color={c.onHoney} />
          <T variant="heading" style={{ color: c.onHoney }}>
            {t('paywallTitle')}
          </T>
        </Row>
        <T style={{ color: c.onHoney }}>{t('paywallSub')}</T>
      </Card>

      <Card style={{ gap: 8 }}>
        {features.map((f) => (
          <Row key={f} style={{ alignItems: 'flex-start' }}>
            <Ionicons name="checkmark-circle" size={20} color={c.mint} />
            <T style={{ flex: 1 }}>{f}</T>
          </Row>
        ))}
      </Card>

      {ent?.active ? (
        <Card tone="soft" style={{ gap: 6 }} >
          <T variant="heading" color="mint" testID="plus-active">
            {t('paywallActive')}
          </T>
          {ent.expiresAt ? <T color="textMuted">{t('paywallActiveUntil', { date: new Date(ent.expiresAt).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) })}</T> : null}
          {!ent.willRenew ? <Pill label={t('paywallWillNotRenew')} fg={c.coral} bg={c.coralSoft} /> : null}
          {support === 'ok' ? <Button variant="secondary" label={t('paywallManage')} icon="settings-outline" onPress={() => manageSubscription().catch(() => undefined)} /> : null}
        </Card>
      ) : (
        <PlanCards
          plans={
            support === 'ok' && plans && plans.length > 0
              ? plans.map((p) => ({ id: p.id, kind: p.kind, price: p.price, plan: p as Plan | null }))
              : (['monthly', 'yearly'] as const).map((kind) => ({ id: kind, kind, price: formatPrice(LIST_PRICES[currency][kind], currency, locale), plan: null }))
          }
          fromStore={support === 'ok' && !!plans && plans.length > 0}
          currency={currency}
          busy={busy}
          pending={pending}
          onBuy={buy}
        />
      )}
      {!ent?.active && support !== 'ok' ? (
        <T variant="caption" color="textMuted" testID="paywall-unavailable">
          {t(unavailable[support] as 'paywallWeb')}
        </T>
      ) : null}

      {pending ? <T color="textMuted">{t('paywallPending')}</T> : null}
      {info ? <T color="mint">{info}</T> : null}
      <ErrorText message={error} />
      {support === 'ok' ? <Button variant="ghost" label={t('paywallRestore')} onPress={restore} loading={busy === 'restore'} disabled={busy !== null} /> : null}

      <T variant="caption" color="textMuted">
        {t('paywallLegal')}
      </T>
      <LegalLinks />
    </Screen>
  );
}

type ShownPlan = { id: string; kind: 'monthly' | 'yearly'; price: string; plan: Plan | null };

function PlanCards({ plans, fromStore, currency, busy, pending, onBuy }: { plans: ShownPlan[]; fromStore: boolean; currency: string; busy: string | null; pending: boolean; onBuy: (p: Plan) => void }) {
  const c = useTheme();
  const { t } = useT();
  return (
    <>
      {plans.map((p) => (
        <Card key={p.id} style={{ gap: 6 }} >
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="bodyBold">{p.kind === 'monthly' ? t('paywallMonthly') : t('paywallYearly')}</T>
            {p.kind === 'yearly' ? <Pill label={`${t('paywallBest')} · ${t('paywallSave', { n: yearlySaving(currency as 'EUR') })}`} fg={c.onHoney} bg={c.honey} /> : null}
          </Row>
          <T variant="heading" testID={`price-${p.kind}`}>
            {t(p.kind === 'monthly' ? 'paywallPerMonth' : 'paywallPerYear', { price: p.price })}
          </T>
          <Button label={t('paywallBuy')} onPress={() => p.plan && onBuy(p.plan)} loading={busy === p.id} disabled={!p.plan || busy !== null || pending} />
        </Card>
      ))}
      <T variant="caption" color="textMuted" testID="price-source">
        {fromStore ? t('paywallPriceStore') : t('paywallPriceEstimate', { currency })}
      </T>
    </>
  );
}
