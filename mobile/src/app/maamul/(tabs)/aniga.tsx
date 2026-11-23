/** Staff "me": account, role and what it allows, volunteers, switch to the public view, the full web portal, sign out. */
import { router } from 'expo-router';
import { Linking, Text, View } from 'react-native';

import { Stat, StaffHeader, StaffScroll } from '@/components/staff';
import { Radius } from '@/constants/theme';
import { SITE } from '@/lib/config';
import { useDesk } from '@/lib/desk';
import { ago, intlPhone } from '@/lib/format';
import { ROLE_LABEL, useSession } from '@/lib/session';
import { Icon } from '@/ui/icon';
import { Avatar, Button, Card, Tag, Txt, useTheme } from '@/ui/kit';

const CAN: Record<string, string[]> = {
  maamule: ['Wax walba: isticmaalayaasha, dejinta, ansixinta', 'Kharash ma ansixin kartid haddii adigu diiwaan gelisay'],
  guddi: ['Ansixi ama diid kharashyada', 'Go’aami codsiyada caawimaadda'],
  xisaabiye: ['Diiwaan geli tabarucyada iyo kharashyada', 'Kharashkaaga waxaa ansixiya qof kale'],
};

export default function StaffMe() {
  const t = useTheme();
  const { profile, factorId, signOut } = useSession();
  const { desk } = useDesk();
  const vols = desk?.volunteers || [];
  return (
    <StaffScroll header={
      <StaffHeader title={profile!.full_name} sub={ROLE_LABEL[profile!.role]} right={<Avatar name={profile!.full_name} size={54} />}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Stat dark icon="shield" n={ROLE_LABEL[profile!.role]} l="Doorka" />
          <Stat dark icon="lock" n={factorId ? 'Shidan' : 'Dami'} l="Xaqiijin labaad" warn={!factorId} />
        </View>
      </StaffHeader>
    }>
      <Card style={{ gap: 8 }}>
        <Txt v="h3">Waxa doorkaagu kuu oggolaado</Txt>
        {(CAN[profile!.role] || []).map((x) => (
          <View key={x} style={{ flexDirection: 'row', gap: 10 }}>
            <Icon name="check" size={16} color={t.pri} width={2.2} />
            <Txt style={{ flex: 1, fontSize: 14.5 }}>{x}</Txt>
          </View>
        ))}
      </Card>

      <View style={{ gap: 10 }}>
        <Txt v="eyebrow">Mutadawiciinta · {vols.length}</Txt>
        {vols.slice(0, 6).map((v) => (
          <Card key={v.id} pad={14}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar name={v.full_name} />
              <View style={{ flex: 1 }}>
                <Txt v="h3">{v.full_name}</Txt>
                <Txt v="small" numberOfLines={1}>{[v.skills.join(', '), v.area, ago(v.created_at)].filter(Boolean).join(' · ')}</Txt>
              </View>
              {v.status === 'cusub' ? <Tag text="Cusub" tone="info" /> : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <Button title="Wac" icon="phone" small style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:+${intlPhone(v.phone)}`)} />
              <Button title="WhatsApp" icon="wa" small kind="secondary" style={{ flex: 1 }} onPress={() => Linking.openURL(`https://wa.me/${intlPhone(v.phone)}`)} />
            </View>
          </Card>
        ))}
        {!vols.length ? <Txt v="small">Weli mutadawac ma jiro.</Txt> : null}
      </View>

      <View style={{ borderRadius: Radius.lg, borderWidth: 1, borderColor: t.line, backgroundColor: t.surface, padding: 6, gap: 4 }}>
        <Button title="Muuqaalka dadweynaha" kind="ghost" icon="globe" onPress={() => router.replace('/')} />
        <Button title="Portalka buuxa (warbixinno, xisaabaad, dejin)" kind="ghost" icon="ext" onPress={() => Linking.openURL(`${SITE}/maamulka.html`)} />
      </View>
      <Button title="Ka bax" kind="secondary" icon="logout" onPress={async () => { await signOut(); router.replace('/'); }} />
      <Text style={{ textAlign: 'center', color: t.muted, fontSize: 12 }}>Wax kasta oo aad halkan ku samayso waxaa qora diiwaanka isbeddellada.</Text>
    </StaffScroll>
  );
}
