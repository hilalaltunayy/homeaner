import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar, Button, Card, Row, Screen, T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { roleLabel } from '@/lib/format';
import { useSession } from '@/providers/session';

export default function Profil() {
  const c = useTheme();
  const { me, acting, isDemo, signOut, actAs } = useSession();
  if (!me) return null;

  return (
    <Screen>
      <Row gap={14}>
        <Avatar name={me.displayName} color={me.avatarColor} size={64} />
        <Card style={{ flex: 1, padding: 0, borderWidth: 0, backgroundColor: 'transparent' }}>
          <T variant="title">{me.displayName}</T>
          <T color="textMuted">{roleLabel[me.role]}</T>
        </Card>
      </Row>

      {acting && acting.id !== me.id ? (
        <Card tone="soft">
          <T>Bu cihaz şu an {acting.displayName} olarak kullanılıyor.</T>
          <Button label="Kendi hesabıma dön" onPress={() => actAs(null)} />
        </Card>
      ) : null}

      <Card tone="honey">
        <Row>
          <Ionicons name="star" size={20} color={c.onHoney} />
          <T variant="heading" style={{ color: c.onHoney }}>
            Aile+
          </T>
        </Row>
        <T style={{ color: c.onHoney }}>
          Sınırsız üye ve görev, ayda 300 Vız fotoğraf kontrolü, haftalık özet, hedef kavanozları ve Kovan Ligi.
        </T>
        <T variant="caption" style={{ color: c.onHoney }}>
          Satın alma RevenueCat ile geliştirme derlemesinde bağlanacak.
        </T>
      </Card>

      <Card>
        <T variant="heading">Ayarlar</T>
        <T color="textMuted">Bildirimler, ceza ayarı, bal kuru ve gizlilik ayarları burada olacak.</T>
      </Card>

      {isDemo ? (
        <T variant="caption" color="textMuted">
          Demo modundasın. Değişiklikler kaydedilmez.
        </T>
      ) : null}
      <Button variant="secondary" label={isDemo ? 'Demodan çık' : 'Çıkış yap'} icon="log-out-outline" onPress={signOut} />
    </Screen>
  );
}
