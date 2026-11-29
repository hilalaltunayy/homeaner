import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { demoFamily, demoMembers } from '@/lib/demo-data';
import { repo } from '@/lib/repo';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { isParentRole, type Family, type Member } from '@/lib/types';

type Status = 'loading' | 'signedOut' | 'signedIn';

type SessionValue = {
  status: Status;
  isDemo: boolean;
  family: Family | null;
  /** Oturumu açan yetişkinin üyelik kaydı. */
  me: Member | null;
  /** Çocuk modunda cihazı kullanan kişi; normalde `me` ile aynı. */
  acting: Member | null;
  members: Member[];
  isParent: boolean;
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string): Promise<void>;
  enterDemo(): void;
  signOut(): Promise<void>;
  createFamily(name: string, myName: string): Promise<void>;
  joinFamily(code: string, myName: string): Promise<void>;
  reloadFamily(): Promise<void>;
  actAs(memberId: string | null): void;
  setPenalties(enabled: boolean): Promise<void>;
};

const Ctx = createContext<SessionValue | null>(null);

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
  const [session, setSession] = useState<Session | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [me, setMe] = useState<Member | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  const loadFamily = useCallback(async (userId: string) => {
    if (!supabase) return;
    const mine = await supabase.from('family_members').select('*, families(*)').eq('user_id', userId).limit(1).maybeSingle();
    if (mine.error) throw new Error(mine.error.message);
    if (!mine.data) {
      setFamily(null);
      setMe(null);
      setMembers([]);
      return;
    }
    setFamily(mapFamily(mine.data.families));
    setMe(mapMember(mine.data));
    const all = await supabase.from('family_members').select('*').eq('family_id', mine.data.family_id).order('created_at');
    setMembers((all.data ?? []).map(mapMember));
  }, []);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setStatus(data.session ? 'signedIn' : 'signedOut');
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setStatus(s ? 'signedIn' : 'signedOut');
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session?.user) loadFamily(session.user.id).catch(console.warn);
  }, [session?.user, loadFamily]);

  const value = useMemo<SessionValue>(() => {
    const acting = members.find((m) => m.id === actingId) ?? me;
    return {
      status,
      isDemo,
      family,
      me,
      acting,
      members,
      isParent: acting ? isParentRole(acting.role) : false,

      async signIn(email, password) {
        if (!supabase) throw new Error('notConfigured');
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw new Error(error.message);
      },
      async signUp(email, password) {
        if (!supabase) throw new Error('notConfigured');
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw new Error(error.message);
      },
      enterDemo() {
        setIsDemo(true);
        setFamily(demoFamily);
        setMembers(demoMembers);
        setMe(demoMembers[0]);
        setStatus('signedIn');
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
        await supabase.auth.signOut();
        setFamily(null);
        setMe(null);
        setMembers([]);
      },
      async createFamily(name, myName) {
        if (!supabase || !session) return;
        const { error } = await supabase.rpc('create_family', { p_name: name, p_display_name: myName });
        if (error) throw new Error(error.message);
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
      },
      actAs(memberId) {
        setActingId(memberId);
      },
      async setPenalties(enabled) {
        if (!family) return;
        await repo.setPenalties(family.id, enabled);
        setFamily({ ...family, penaltiesEnabled: enabled });
      },
    };
  }, [status, isDemo, family, me, members, actingId, session, loadFamily]); // eslint-disable-line react-hooks/exhaustive-deps

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession, SessionProvider içinde kullanılmalı');
  return v;
}
