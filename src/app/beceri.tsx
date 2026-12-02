/**
 * Beceri Yolu: çocuğun yaşına uygun hayat becerileri. Çocuk "öğreniyorum" der, ebeveyn "öğrendi" diye işaretler.
 */
import { useState } from 'react';
import { View } from 'react-native';

import { FeatureInfo } from '@/components/feature-info';
import { ChoreTile } from '@/components/task-row';
import { TopBar } from '@/components/top-bar';
import { Card, Chip, ErrorText, ProgressBar, Row, Screen, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { skillsForAge, type SkillStatus } from '@/lib/family-life';
import { repo, useQuery } from '@/lib/repo';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

export default function Beceri() {
  const { t, tError } = useT();
  const { family, members, acting, isParent } = useSession();
  const fid = family!.id;
  const { data: skills } = useQuery(() => repo.listSkills(fid), [fid]);
  const kids = members.filter((m) => m.role === 'child' || m.role === 'teen');
  const visible = isParent ? kids : kids.filter((m) => m.id === acting?.id);
  const [who, setWho] = useState<string | null>(null);
  const kid = visible.find((m) => m.id === who) ?? visible[0];
  const [error, setError] = useState<string | null>(null);

  if (!kid) {
    return (
      <Screen>
        <TopBar title={t('feat_skills_name')} />
        <FeatureInfo feature="skills" />
        <T color="textMuted">{t('skillsNoKids')}</T>
      </Screen>
    );
  }

  const age = kid.birthYear ? new Date().getFullYear() - kid.birthYear : null;
  const list = skillsForAge(age);
  const statusOf = (id: string) => skills?.find((s) => s.memberId === kid.id && s.skillId === id)?.status ?? null;
  const mastered = list.filter((s) => statusOf(s.id) === 'mastered').length;

  async function set(id: (typeof list)[number]['id'], status: SkillStatus | null) {
    setError(null);
    try {
      await repo.setSkill(kid.id, id, status);
    } catch (e) {
      setError(tError(e));
    }
  }

  return (
    <Screen>
      <TopBar title={t('feat_skills_name')} />
      <FeatureInfo feature="skills" />
      {visible.length > 1 ? (
        <Row style={{ flexWrap: 'wrap' }}>
          {visible.map((m) => (
            <Chip key={m.id} label={m.displayName} selected={kid.id === m.id} onPress={() => setWho(m.id)} />
          ))}
        </Row>
      ) : null}
      <Card style={{ gap: 6 }}>
        <T variant="heading">{t('skillsFor', { name: kid.displayName })}</T>
        <ProgressBar ratio={list.length ? mastered / list.length : 0} done={mastered === list.length && mastered > 0} />
        <T variant="caption" color="textMuted" testID="skills-progress">
          {t('skillsProgress', { n: mastered, total: list.length })}
        </T>
        {!isParent ? (
          <T variant="caption" color="textMuted">
            {t('skillsParentHint')}
          </T>
        ) : null}
      </Card>
      <ErrorText message={error} />
      {list.map((s) => {
        const st = statusOf(s.id);
        return (
          <Card key={s.id} tone={st === 'mastered' ? 'soft' : 'surface'} style={{ gap: Spacing.sm }}>
            <View testID={`skill-${s.id}`} style={{ gap: Spacing.sm }}>
              <Row>
                <ChoreTile icon={s.icon} size={36} />
                <View style={{ flex: 1 }}>
                  <T variant="bodyBold">{t(`skill_${s.id}`)}</T>
                  <T variant="caption" color="textMuted">
                    {t('skillAge', { n: s.age })}
                  </T>
                </View>
              </Row>
              <Row style={{ flexWrap: 'wrap' }}>
                <Chip label={t('skillNotYet')} selected={!st} onPress={() => set(s.id, null)} />
                <Chip icon="time-outline" label={t('skillLearning')} selected={st === 'learning'} onPress={() => set(s.id, 'learning')} />
                {isParent || st === 'mastered' ? (
                  <Chip icon="trophy-outline" label={t('skillMastered')} selected={st === 'mastered'} onPress={() => (isParent ? set(s.id, 'mastered') : undefined)} />
                ) : null}
              </Row>
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}
