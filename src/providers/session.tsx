import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import * as Linking from 'expo-linking';

import { demoFamily, demoMembers } from '@/lib/demo-data';
import { LEGAL_VERSION } from '@/lib/legal';
import { initPurchases, resetPurchases } from '@/lib/purchases';
import { confirmedUrl } from '@/lib/site';
import { listenNotificationTaps, registerForPush } from '@/lib/push';
import { demoRedeemDeviceCode, onRepoChange, repo } from '@/lib/repo';
import { usePrefs } from '@/providers/prefs';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { isParentRole, type Family, type Member } from '@/lib/types';

/** offline: oturum var ama kovan bilgisi yüklenemedi (internet yok). Bu durumda "kovan kur" ekranı ASLA açılmaz. */
type Status = 'loading' | 'signedOut' | 'signedIn' | 'offline';

type SessionValue = {
  status: Status;
  isDemo: boolean;
  family: Family | null;
  /** Bu cihazda oturum açan kişinin üyelik kaydı (ebeveyn ya da bağlı çocuk cihazı). */
  me: Member | null;
  /** Çocuk modunda cihazı kullanan kişi; normalde `me` ile aynı. */
  acting: Member | null;
  members: Member[];
  /** Ekranda ebeveyn işlemleri gösterilsin mi (çocuk modunda false). */
  isParent: boolean;
  /** Ebeveyn telefonu şu an çocuk modunda mı. */
  inChildMode: boolean;
  /** Bu cihaz bir çocuğun kendi cihazı mı (kendi hesabı çocuk rolünde). */
  isChildDevice: boolean;
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string): Promise<void>;
  /** Şifre yenileme bağlantısını e-postaya gönderir. */
  resetPassword(email: string): Promise<void>;
  /** Hesabı ve (tek ebeveynse) kovanı kalıcı olarak siler. Sunucudaki delete-account fonksiyonunu çağırır. */
  deleteAccount(): Promise<void>;
  enterDemo(): void;
  signOut(): Promise<void>;
  createFamily(name: string, myName: string): Promise<void>;
  joinFamily(code: string, myName: string): Promise<void>;
  reloadFamily(): Promise<void>;
  /** Kovan yüklenemediyse (offline) yeniden dener. */
  retryLoad(): void;
  /** Ebeveyn telefonunu bir çocuğa verir. PIN'in daha önce belirlenmiş olması gerekir. */
  enterChildMode(memberId: string): Promise<void>;
  /** Ebeveyn PIN'i doğruysa ebeveyn ekranına döner; yanlışsa E_PIN_WRONG. */
  exitChildMode(pin: string): Promise<void>;
  /** Çocuğun kendi cihazını 6 haneli kodla kovana bağlar (e-posta / şifre yok). */
  linkChildDevice(code: string): Promise<void>;
  setPenalties(enabled: boolean): Promise<void>;
};

const Ctx = createContext<SessionValue | null>(null);
const actingKey = (userId: string) => `homeaner.acting.v1.${userId}`;

const mapFamily = (f: any): Family => ({
  id: f.id,
  name: f.name,
  balRate: Number(f.bal_rate),
  currency: f.currency,
  penaltiesEnabled: f.penalties_enabled,
});

const mapMember = (m: any): Member => ({
  id: m.id,
  familyId: m.family_id,
  userId: m.user_id,
  displayName: m.display_name,
  role: m.role,
  birthYear: m.birth_year,
  avatarColor: m.avatar_color,
});

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>(isSupabaseConfigured ? 'loading' : 'signedOut');
  const [isDemo, setIsDemo] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [session, setSession] = useState<Session | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [me, setMe] = useState<Member | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const { activeLang } = usePrefs();

  const deviceUserId = isDemo ? 'demo' : session?.user.id;

  // Çocuk modu kalıcıdır: sayfa yenilense ya da uygulama kapanıp açılsa bile ebeveyn ekranına
  // PIN'siz dönülmez.
  const persistActing = useCallback(
    (id: string | null) => {
      setActingId(id);
      if (!deviceUserId) return;
      (id ? AsyncStorage.setItem(actingKey(deviceUserId), id) : AsyncStorage.removeItem(actingKey(deviceUserId))).catch(() => {});
    },
    [deviceUserId],
  );

  const loadFamily = useCallback(async (userId: string) => {
    if (!supabase) return;
    const mine = await supabase
      .from('family_members')
      // İki tablo arasında iki bağ var (üyelik ve sosyal onay); hangisinin kullanılacağı belirtilmeli.
      .select('*, families!family_members_family_id_fkey(*)')
      .eq('user_id', userId)
      .is('archived_at', null)
      .order('created_at') // birden fazla kovan varsa her zaman ilk katılınan
      .limit(1)
      .maybeSingle();
    if (mine.error) throw new Error(mine.error.message);
    if (!mine.data) {
      setFamily(null);
      setMe(null);
      setMembers([]);
      return;
    }
    setFamily(mapFamily(mine.data.families));
    setMe(mapMember(mine.data));
    setMembers(await repo.listMembers(mine.data.family_id));
    const saved = await AsyncStorage.getItem(actingKey(userId)).catch(() => null);
    setActingId(saved);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (!data.session) setStatus('signedOut');
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (!s) setStatus('signedOut');
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session?.user) return;
    // "signedIn" ancak kovan bilgisi geldikten sonra olur; yoksa kovanı olan kişi bir an "kovan kur" ekranını görürdü
    let alive = true;
    loadFamily(session.user.id)
      .then(() => alive && setStatus('signedIn'))
      .catch((e) => {
        console.warn('[Homeaner] kovan yüklenemedi', e);
        if (alive) setStatus((prev) => (prev === 'signedIn' ? prev : 'offline'));
      });
    return () => {
      alive = false;
    };
  }, [session?.user, loadFamily, attempt]);

  // Uygulama dili hesaba yazılır; şifre yenileme gibi e-postalar bu dilde gider. Çocuk cihazının e-postası yok.
  const langSent = useRef<string | null>(null);
  const savedLang = session?.user.user_metadata?.lang;
  const isDeviceAccount = session?.user.user_metadata?.kind === 'child_device';
  useEffect(() => {
    if (!supabase || status !== 'signedIn' || !session?.user || isDeviceAccount || savedLang === activeLang) return;
    const key = `${session.user.id}:${activeLang}`;
    if (langSent.current === key) return; // aynı değer için bir kez dene
    langSent.current = key;
    supabase.auth.updateUser({ data: { lang: activeLang } }).catch(() => undefined);
  }, [session?.user, status, isDeviceAccount, savedLang, activeLang]);

  // Canlı güncelleme: kovanda biri bir şey yapınca ekranlar kendiliğinden tazelenir
  const userId = session?.user.id;
  const familyId = family?.id;
  useEffect(() => {
    if (!familyId || !userId) return;
    return repo.watch(familyId, userId);
  }, [familyId, userId]);

  // Satın alma kütüphanesi: ebeveyn oturumu açılınca kovan kimliğiyle hazırlanır (çocuk cihazında ve demoda atlanır)
  const purchaseFamilyId = !isDemo && family && me && isParentRole(me.role) ? family.id : null;
  useEffect(() => {
    if (purchaseFamilyId) initPurchases(purchaseFamilyId).catch(() => undefined);
    else resetPurchases().catch(() => undefined);
  }, [purchaseFamilyId]);

  // Telefon bildirimi izni ve dokununca ilgili göreve gitme (web'de ve demo'da atlanır)
  useEffect(() => {
    if (!familyId || !userId) return;
    registerForPush(activeLang).catch((e) => console.warn('[Homeaner] bildirim kaydı başarısız', e));
    return listenNotificationTaps();
  }, [familyId, userId, activeLang]);

  const reloadMembers = useCallback(async () => {
    if (!family) return;
    const list = await repo.listMembers(family.id);
    setMembers(list);
    setMe((prev) => (prev ? (list.find((m) => m.id === prev.id) ?? prev) : prev));
  }, [family]);

  // Üye eklendiğinde / arşivlendiğinde listeyi tazele
  useEffect(() => {
    if (!family) return;
    const listener = () => {
      reloadMembers().catch(console.warn);
    };
    return onRepoChange(listener);
  }, [family, reloadMembers]);

  const value = useMemo<SessionValue>(() => {
    const actingMember = actingId ? members.find((m) => m.id === actingId) : undefined;
    const acting = actingMember ?? me;
    const isChildDevice = !!me && !isParentRole(me.role);
    return {
      status,
      isDemo,
      family,
      me,
      acting,
      members,
      isParent: acting ? isParentRole(acting.role) : false,
      inChildMode: !!actingMember && actingMember.id !== me?.id,
      isChildDevice,

      async signIn(email, password) {
        if (!supabase) throw new Error('notConfigured');
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw new Error(error.message);
      },
      async signUp(email, password) {
        if (!supabase) throw new Error('notConfigured');
        // Onay kaydı: hangi sürümü ne zaman kabul etti (kullanıcının kendi meta verisinde saklanır)
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            // lang: e-postalar kullanıcının dilinde gider (supabase/templates)
            data: { consent_version: LEGAL_VERSION, consent_at: new Date().toISOString(), lang: activeLang },
            emailRedirectTo: confirmedUrl(activeLang),
          },
        });
        if (error) throw new Error(error.message);
      },
      async resetPassword(email) {
        if (!supabase) throw new Error('notConfigured');
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: Linking.createURL('/sifre-yenile') });
        if (error) throw new Error(error.message);
      },
      retryLoad() {
        setStatus('loading');
        setAttempt((n) => n + 1);
      },
      async deleteAccount() {
        if (!supabase) throw new Error('notConfigured');
        const { data, error } = await supabase.functions.invoke('delete-account', { body: {} });
        if (error || !data?.ok) throw new Error('E_DELETE_FAILED');
        await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
        setFamily(null);
        setMembers([]);
        setMe(null);
      },
      enterDemo() {
        setIsDemo(true);
        setFamily(demoFamily);
        setMembers(demoMembers.map((m) => ({ ...m })));
        setMe(demoMembers[0]);
        setStatus('signedIn');
        AsyncStorage.getItem(actingKey('demo'))
          .then((saved) => setActingId(saved))
          .catch(() => {});
      },
      async signOut() {
        setActingId(null);
        if (isDemo || !supabase) {
          setIsDemo(false);
          setFamily(null);
          setMe(null);
          setMembers([]);
          setStatus('signedOut');
          return;
        }
        // Yalnızca bu cihaz: internet yokken de çalışır, eşin ya da tabletin oturumunu kapatmaz
        await supabase.auth.signOut({ scope: 'local' });
        setFamily(null);
        setMe(null);
        setMembers([]);
      },
      async createFamily(name, myName) {
        if (!supabase || !session) return;
        const { data: fid, error } = await supabase.rpc('create_family', { p_name: name, p_display_name: myName });
        if (error) throw new Error(error.message);
        // Tekrarlayan görevlerin saati kovanın saat dilimine göre hesaplanır
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (tz && fid) await repo.setTimezone(fid as string, tz).catch(console.warn);
        await loadFamily(session.user.id);
      },
      async joinFamily(code, myName) {
        if (!supabase || !session) return;
        const { error } = await supabase.rpc('join_family', { p_code: code.trim().toUpperCase(), p_display_name: myName });
        if (error) throw new Error(error.message);
        await loadFamily(session.user.id);
      },
      async reloadFamily() {
        if (session?.user) await loadFamily(session.user.id);
        else await reloadMembers();
      },
      async enterChildMode(memberId) {
        if (!me || !isParentRole(me.role)) throw new Error('E_NOT_PARENT');
        const pins = await repo.membersWithPin(me.familyId);
        if (!pins.includes(me.id)) throw new Error('E_PIN_NOT_SET');
        persistActing(memberId);
      },
      async exitChildMode(pin) {
        if (!me) return;
        try {
          const ok = await repo.verifyPin(me.id, pin);
          if (!ok) throw new Error('E_PIN_WRONG');
        } catch (e) {
          // PIN hiç yoksa kilitli kalınmaz (çocuk modu PIN'siz açılamadığı için atlatılacak bir kilit de yok)
          if (!(e instanceof Error && /E_PIN_NOT_SET/.test(e.message))) throw e;
        }
        persistActing(null);
      },
      async linkChildDevice(code) {
        const clean = code.trim().toUpperCase();
        if (!supabase) {
          // Demo: kodu bellekte doğrula ve o çocuğun cihazıymış gibi aç
          const memberId = demoRedeemDeviceCode(clean);
          const child = demoMembers.find((m) => m.id === memberId);
          setIsDemo(true);
          setFamily(demoFamily);
          setMembers(demoMembers.map((m) => ({ ...m })));
          setMe(child ? { ...child, userId: `demo-device-${child.id}` } : null);
          setActingId(null);
          setStatus('signedIn');
          return;
        }
        const res = await supabase.functions.invoke('child-device', { body: { code: clean } });
        if (res.error) {
          const body = await (res.error as { context?: Response }).context?.json?.().catch(() => null);
          throw new Error(body?.code ?? res.error.message);
        }
        const { email, password } = res.data as { email: string; password: string };
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw new Error(error.message);
      },
      async setPenalties(enabled) {
        if (!family) return;
        await repo.setPenalties(family.id, enabled);
        setFamily({ ...family, penaltiesEnabled: enabled });
      },
    };
  }, [status, isDemo, family, me, members, actingId, session, loadFamily, reloadMembers, persistActing, activeLang]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession, SessionProvider içinde kullanılmalı');
  return v;
}
