/**
 * Sosyal sekmesi: Kovan Puanı, mevsimlik etkinlikler, birlikte hedefler, dost kovanlar ve lig.
 * Aile içi bölümler herkese açıktır; dostlar ve lig ancak ebeveyn Kovan Sözü'nü kabul edince açılır.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FamilyHub } from '@/components/feature-info';
import { ScoreCard } from '@/components/score-card';
import { Garland, SeasonTree, useSeason } from '@/components/season';
import { Button, Card, ErrorText, Field, Pill, ProgressBar, Row, Screen, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repo, useQuery } from '@/lib/repo';
import { CHEERS, MIN_RANKED_TASKS } from '@/lib/social';
import type { Challenge, Friend, League, SocialEvent } from '@/lib/types';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

type Run = (key: string, fn: () => Promise<unknown>, done?: string) => Promise<void>;

export default function Sosyal() {
  const { t, tError } = useT();
  const { family, isParent } = useSession();
  const fid = family!.id;
  const { data: score, error: scoreError } = useQuery(() => repo.familyScore(fid), [fid]);
  const { data: social } = useQuery(() => repo.socialOverview(fid), [fid]);
  const { data: events } = useQuery(() => repo.listEvents(fid), [fid]);
  const { data: challenges } = useQuery(() => repo.listChallenges(fid), [fid]);
  const inLeague = !!social?.enabled && social.league;
  const { data: league } = useQuery(() => (inLeague ? repo.leagueTable(fid) : Promise.resolve(null)), [fid, inLeague]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [code, setCode] = useState('');

  const run: Run = async (key, fn, done) => {
    setBusy(key);
    setError(null);
    setInfo(null);
    try {
      await fn();
      if (done) setInfo(done);
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen>
      <Garland />
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View style={{ flex: 1, gap: 4 }}>
          <T variant="title">{t('socialTitle')}</T>
          <T color="textMuted">{t('socialPurpose')}</T>
        </View>
        <SeasonCorner />
      </Row>
      <ErrorText message={error ?? (scoreError ? tError(scoreError) : null)} />
      {info ? <T color="mint">{info}</T> : null}

      <FamilyHub />

      {score ? <ScoreCard score={score} onShare={() => router.push('/paylas')} /> : null}

      {events?.length ? (
        <>
          <T variant="heading">{t('events')}</T>
          {events.map((e) => (
            <EventCard key={e.id} e={e} />
          ))}
        </>
      ) : null}

      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="heading">{t('challenges')}</T>
        {isParent ? <Button variant="secondary" icon="add" label={t('startChallenge')} onPress={() => router.push('/hedef-baslat')} /> : null}
      </Row>
      <T variant="caption" color="textMuted">
        {t('challengesHint')}
      </T>
      {(challenges ?? []).map((ch) => (
        <ChallengeCard key={ch.id} ch={ch} familyId={fid} busy={busy} run={run} />
      ))}

      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="heading">{t('friendHives')}</T>
        {social?.enabled && isParent ? (
          <Button variant="ghost" icon="settings-outline" label={t('socialSettings')} onPress={() => router.push('/kovan-sozu')} />
        ) : null}
      </Row>

      {social && !social.enabled ? (
        <Card tone="soft" style={{ gap: Spacing.sm }}>
          <T variant="bodyBold">{t('socialOffTitle')}</T>
          <T color="textMuted">{isParent ? t('socialOffParent') : t('socialOffChild')}</T>
          {isParent ? <Button icon="shield-checkmark-outline" label={t('readPledge')} onPress={() => router.push('/kovan-sozu')} /> : null}
        </Card>
      ) : null}

      {social?.enabled ? (
        <>
          {CHEERS.some((x) => social.cheers[x.kind]) ? (
            <Card tone="soft">
              <T variant="bodyBold">{t('cheersReceived')}</T>
              <Row style={{ flexWrap: 'wrap' }}>
                {CHEERS.filter((x) => social.cheers[x.kind]).map((x) => (
                  <T key={x.kind}>
                    {x.emoji} {t(`cheer_${x.kind}`)} ×{social.cheers[x.kind]}
                  </T>
                ))}
              </Row>
            </Card>
          ) : null}

          {social.friends.length === 0 ? <T color="textMuted">{t('noFriends')}</T> : null}
          {social.friends.map((f) => (
            <FriendCard key={f.linkId} f={f} familyId={fid} busy={busy} run={run} />
          ))}

          {isParent ? (
            <Card style={{ gap: Spacing.sm }}>
              <T variant="label" color="textMuted">
                {t('yourCode')}
              </T>
              <View testID="hive-code">
                <T variant="title" selectable>
                  {social.code}
                </T>
              </View>
              <Field label={t('friendCode')} value={code} onChangeText={(v) => setCode(v.toUpperCase())} autoCapitalize="characters" maxLength={6} />
              <Button
                variant="secondary"
                icon="person-add-outline"
                label={t('addFriend')}
                disabled={code.trim().length < 6}
                loading={busy === 'add'}
                onPress={() =>
                  run(
                    'add',
                    async () => {
                      await repo.requestFriend(fid, code);
                      setCode('');
                    },
                    t('requestSentFriend'),
                  )
                }
              />
            </Card>
          ) : null}

          <T variant="heading">{t('league')}</T>
          {social.league ? (
            league ? (
              <LeagueCard league={league} verifiedDone={score?.verifiedDone ?? 0} />
            ) : null
          ) : (
            <T color="textMuted">{t('leagueOff')}</T>
          )}
        </>
      ) : null}
    </Screen>
  );
}

function EventCard({ e }: { e: SocialEvent }) {
  const c = useTheme();
  const { t, locale } = useT();
  const date = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long' });
  return (
    <Card tone={e.earned ? 'soft' : 'surface'} style={{ gap: 6 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row style={{ flex: 1 }}>
          <Ionicons name={e.earned ? 'trophy' : 'sparkles-outline'} size={20} color={c.honeyDeep} />
          <T variant="bodyBold" style={{ flex: 1 }}>
            {t(`event_${e.id}` as 'event_december_2026')}
          </T>
        </Row>
        <T variant="caption" color="textMuted">
          {e.active ? t('eventUntil', { date: date(e.endsOn) }) : t('eventFrom', { date: date(e.startsOn) })}
        </T>
      </Row>
      <ProgressBar ratio={e.progress / e.target} done={e.earned} />
      <T variant="caption" color={e.earned ? 'mint' : 'textMuted'}>
        {e.earned ? t('eventEarned') : t('eventProgress', { n: e.progress, target: e.target })}
      </T>
    </Card>
  );
}

function ChallengeCard({ ch, familyId, busy, run }: { ch: Challenge; familyId: string; busy: string | null; run: Run }) {
  const { t } = useT();
  const { isParent } = useSession();
  const [now] = useState(() => Date.now());
  const left = Math.ceil((new Date(ch.endsAt).getTime() - now) / 86_400_000);
  const done = ch.progress >= ch.target;
  return (
    <Card style={{ gap: 6 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="bodyBold" style={{ flex: 1 }}>
          {t(`theme_${ch.theme}`)}
        </T>
        <T variant="caption" color="textMuted">
          {left > 0 ? t('daysLeft', { n: left }) : t('ended')}
        </T>
      </Row>
      {ch.partners.length ? (
        <T variant="caption" color="textMuted">
          {t('challengePartners', { names: ch.partners.join(', ') })}
        </T>
      ) : null}
      <ProgressBar ratio={ch.progress / ch.target} done={done} label={t(`theme_${ch.theme}`)} />
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="caption" color={done ? 'mint' : 'textMuted'}>
          {done ? t('challengeDone') : t('eventProgress', { n: ch.progress, target: ch.target })}
        </T>
        {ch.shared ? (
          <T variant="caption" color="textMuted">
            {t('challengeOurs', { n: ch.ours })}
          </T>
        ) : null}
      </Row>
      {isParent && ch.status === 'invited' ? (
        <Row>
          <Button variant="secondary" label={t('decline')} onPress={() => run(`d${ch.id}`, () => repo.respondChallenge(ch.id, familyId, false))} style={{ flex: 1 }} />
          <Button label={t('join')} loading={busy === `j${ch.id}`} onPress={() => run(`j${ch.id}`, () => repo.respondChallenge(ch.id, familyId, true))} style={{ flex: 1 }} />
        </Row>
      ) : isParent ? (
        <Button variant="ghost" label={t('leaveGoal')} loading={busy === `d${ch.id}`} onPress={() => run(`d${ch.id}`, () => repo.respondChallenge(ch.id, familyId, false))} />
      ) : null}
    </Card>
  );
}

function FriendCard({ f, familyId, busy, run }: { f: Friend; familyId: string; busy: string | null; run: Run }) {
  const c = useTheme();
  const { t } = useT();
  const { isParent } = useSession();
  return (
    <Card style={{ gap: Spacing.sm }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="bodyBold" style={{ flex: 1 }}>
          {f.alias}
        </T>
        {f.status === 'accepted' ? (
          <Pill label={`${t('hiveScore')} ${f.score ?? 0}`} fg={c.honeyDeep} bg={c.honeySoft} />
        ) : !f.incoming ? (
          <Pill label={t('waitingThem')} fg={c.textMuted} bg={c.surfaceAlt} />
        ) : null}
        {isParent && !(f.status === 'pending' && f.incoming) ? (
          <Pressable
            onPress={() => run(`x${f.linkId}`, () => repo.removeFriend(f.linkId))}
            accessibilityRole="button"
            accessibilityLabel={`${t('removeFriendLabel')}: ${f.alias}`}
            hitSlop={10}>
            <Ionicons name="close" size={18} color={c.textMuted} />
          </Pressable>
        ) : null}
      </Row>
      {f.status === 'pending' && f.incoming && isParent ? (
        <Row>
          <Button variant="secondary" label={t('decline')} onPress={() => run(`r${f.linkId}`, () => repo.respondFriend(f.linkId, false))} style={{ flex: 1 }} />
          <Button label={t('accept')} loading={busy === `a${f.linkId}`} onPress={() => run(`a${f.linkId}`, () => repo.respondFriend(f.linkId, true))} style={{ flex: 1 }} />
        </Row>
      ) : null}
      {f.status === 'accepted' && isParent ? (
        <Row style={{ flexWrap: 'wrap' }}>
          {CHEERS.map((x) => {
            const sent = f.sent.includes(x.kind);
            return (
              <Pressable
                key={x.kind}
                disabled={sent}
                onPress={() => run(`c${f.linkId}`, () => repo.sendCheer(familyId, f.familyId, x.kind))}
                accessibilityRole="button"
                accessibilityState={{ selected: sent, disabled: sent }}
                accessibilityLabel={`${t(`cheer_${x.kind}`)}: ${f.alias}`}
                style={[styles.cheer, { borderColor: sent ? c.honey : c.border, backgroundColor: sent ? c.honeySoft : c.surface }]}>
                <T variant="caption">
                  {x.emoji} {t(`cheer_${x.kind}`)}
                </T>
              </Pressable>
            );
          })}
        </Row>
      ) : null}
    </Card>
  );
}

function LeagueCard({ league, verifiedDone }: { league: League; verifiedDone: number }) {
  const c = useTheme();
  const { t, tError } = useT();
  const { family, isParent } = useSession();
  const [reporting, setReporting] = useState<string | null>(null);
  const [reportInfo, setReportInfo] = useState<string | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);

  async function report(reason: 'inappropriate' | 'spam' | 'other') {
    if (!reporting || !family) return;
    setReportError(null);
    try {
      await repo.reportAlias(family.id, reporting, reason);
      setReportInfo(t('reportSent'));
      setReporting(null);
    } catch (e) {
      setReportError(tError(e));
    }
  }
  const inTop = league.top.some((r) => r.me);
  const rows = inTop || !league.me ? league.top : [...league.top, league.me];
  return (
    <Card style={{ gap: 4 }}>
      <View testID="league" style={{ gap: 4 }}>
        <T variant="bodyBold">{t('leagueTop')}</T>
        {rows.map((r, i) => (
          <View key={`${r.position}-${r.alias}`} testID={r.me ? 'league-me' : 'league-row'}>
            {!inTop && i === league.top.length ? <View style={[styles.gap, { backgroundColor: c.border }]} /> : null}
            <Row style={[styles.leagueRow, r.me && { backgroundColor: c.honeySoft }]}>
              <T variant="bodyBold" style={{ width: 34 }}>
                {r.position}.
              </T>
              <T variant={r.me ? 'bodyBold' : 'body'} style={{ flex: 1 }} numberOfLines={1}>
                {r.alias}
              </T>
              <T variant="bodyBold">{r.score}</T>
              {isParent && !r.me ? (
                <Pressable onPress={() => { setReportInfo(null); setReporting(r.alias); }} accessibilityRole="button" accessibilityLabel={`${t('reportAction')}: ${r.alias}`} hitSlop={8} testID="report-alias">
                  <Ionicons name="flag-outline" size={16} color={c.textMuted} />
                </Pressable>
              ) : null}
            </Row>
          </View>
        ))}
        {reporting ? (
          <View testID="report-panel" style={{ gap: 6, paddingVertical: 6 }}>
            <T variant="bodyBold">{t('reportTitle')}</T>
            <T variant="caption" color="textMuted">{reporting}</T>
            <Row style={{ flexWrap: 'wrap' }}>
              {(['inappropriate', 'spam', 'other'] as const).map((k) => (
                <Button key={k} variant="secondary" label={t(`report_${k}`)} onPress={() => report(k)} />
              ))}
              <Button variant="ghost" label={t('cancel')} onPress={() => setReporting(null)} />
            </Row>
          </View>
        ) : null}
        {reportInfo ? <T color="mint">{reportInfo}</T> : null}
        <ErrorText message={reportError} />
        <T variant="caption" color="textMuted">
          {league.me ? t('leagueMe', { n: league.me.position, total: league.total }) : t('leagueNotRanked', { n: Math.max(1, MIN_RANKED_TASKS - verifiedDone) })}
        </T>
        <T variant="caption" color="textMuted">
          {t('leagueReset')}
        </T>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  cheer: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: Radius.pill, borderWidth: 1 },
  leagueRow: { paddingVertical: 6, paddingHorizontal: 8, borderRadius: Radius.md },
  gap: { height: 1, marginVertical: 4 },
});

/** Mevsim açıksa köşede dokunulabilir ağaç ve kısa ipucu. */
function SeasonCorner() {
  const { season } = useSeason();
  const { t } = useT();
  if (!season) return null;
  return (
    <View style={{ alignItems: 'center', gap: 2 }}>
      <SeasonTree size={84} />
      <T variant="caption" color="textMuted">
        {t('seasonTapTree')}
      </T>
    </View>
  );
}
