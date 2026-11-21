/** Ka qayb qaado — give, volunteer, zakat, follow the news, contact. */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Radius, Space } from '@/constants/theme';
import { getOrg, useLoad } from '@/lib/api';
import { SITE } from '@/lib/config';
import { intlPhone, isEmail } from '@/lib/format';
import { friendly, supabase } from '@/lib/supabase';
import { Icon, type IconName } from '@/ui/icon';
import { Button, Card, Field, Notice, Screen, SectionHead, tap, Txt, useTheme } from '@/ui/kit';

export default function TakePart() {
  const t = useTheme();
  const { data: org } = useLoad(getOrg);
  return (
    <Screen top>
      <View style={{ gap: 6 }}>
        <Txt v="eyebrow">Ka qayb qaado</Txt>
        <Txt v="display">Wax kasta oo aad bixiso waa la xisaabtamaa</Txt>
      </View>

      <Animated.View entering={FadeInDown.duration(400)} style={{ gap: 12 }}>
        <Big icon="heart" title="Deeq bixi" text="Dooro olole — waxaad arkaysaa halka ay lacagtaadu tagto iyo cidda ansixisay." onPress={() => router.push('/ololeyaasha')} dark />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Small icon="hand" title="Noqo mutadawac" text="Waqtigaaga iyo xirfaddaada" onPress={() => router.push('/mutadawac')} />
          <Small icon="calc" title="Xisaabi zakada" text="2.5% · nisaabka dahabka" onPress={() => router.push('/zakat')} />
        </View>
      </Animated.View>

      <Card pad={0} style={{ overflow: 'hidden' }}>
        <Image source={require('@/assets/images/photos/biyo-qaadid.webp')} style={{ width: '100%', height: 170 }} contentFit="cover" />
        <View style={{ padding: Space.lg, gap: 4 }}>
          <Txt v="h3">Biyo iyo cunto ayaa ugu badan</Txt>
          <Txt v="small">Baahiyaha ugu badan ee deeqdu gaarto. Sawir tusaale ah · Jowhar 2013 · AMISOM, CC0.</Txt>
        </View>
      </Card>

      <FollowAll />

      <View style={{ gap: 12 }}>
        <SectionHead eyebrow="Nala soo xiriir" title="Albaabkayagu waa furan yahay" />
        <Card pad={6}>
          {org?.phone ? <Contact icon="phone" k="Wac" v={org.phone} onPress={() => Linking.openURL(`tel:+${intlPhone(org.phone)}`)} /> : null}
          {org?.whatsapp || org?.phone ? <Contact icon="wa" k="WhatsApp" v={org?.whatsapp || org?.phone || ''} onPress={() => Linking.openURL(`https://wa.me/${intlPhone(org?.whatsapp || org?.phone)}`)} border /> : null}
          {org?.email ? <Contact icon="mail" k="Iimayl" v={org.email} onPress={() => Linking.openURL(`mailto:${org.email}`)} border /> : null}
          <Contact icon="globe" k="Website" v={SITE.replace('https://', '')} onPress={() => Linking.openURL(SITE)} border />
          {org?.address ? <Contact icon="pin" k="Cinwaanka" v={org.address} border /> : null}
        </Card>
      </View>

      <Card style={{ backgroundColor: t.surface2 }}>
        <Txt v="h3">Sida aan u xisaabtanno</Txt>
        {[
          'Tabaruc kasta waa la diiwaan geliyaa — waxaad helaysaa rasiid.',
          'Kharash kasta waxaa ansixiya xubin guddi oo aan ahayn qofka diiwaan geliyay.',
          'Zakadu waa sanduuq gooni ah — lagama amaahan karo lacagta guud.',
          'Cidna, maamulaha ha ahaadee, ma tirtiri karto diiwaanka isbeddellada.',
        ].map((x) => (
          <View key={x} style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
            <Icon name="check" size={16} color={t.pri} width={2.2} />
            <Txt v="body" style={{ flex: 1, fontSize: 14.5 }}>{x}</Txt>
          </View>
        ))}
        <Button title="Akhri dhammaan" kind="ghost" small icon="ext" style={{ marginTop: 14 }} full={false} onPress={() => Linking.openURL(`${SITE}/xisaabtanka.html`)} />
      </Card>
    </Screen>
  );
}

function Big({ icon, title, text, onPress, dark }: { icon: IconName; title: string; text: string; onPress: () => void; dark?: boolean }) {
  const t = useTheme();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => ({ padding: Space.xl, borderRadius: Radius.xl, backgroundColor: dark ? t.priDeep : t.surface, gap: 14, transform: [{ scale: pressed ? 0.985 : 1 }] })}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={24} color="#E8C987" />
        </View>
        <Icon name="arrow" size={22} color="rgba(255,255,255,0.7)" />
      </View>
      <View style={{ gap: 4 }}>
        <Text style={{ color: '#fff', fontFamily: 'Spectral_600SemiBold', fontSize: 24 }}>{title}</Text>
        <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 14.5, lineHeight: 21 }}>{text}</Text>
      </View>
    </Pressable>
  );
}

function Small({ icon, title, text, onPress }: { icon: IconName; title: string; text: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => ({ flex: 1, padding: Space.lg, gap: 12, borderRadius: Radius.lg, borderWidth: 1, borderColor: t.line, backgroundColor: t.surface, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: t.priSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={21} color={t.pri} />
      </View>
      <View style={{ gap: 2 }}>
        <Txt v="h3">{title}</Txt>
        <Txt v="small">{text}</Txt>
      </View>
    </Pressable>
  );
}

function Contact({ icon, k, v, onPress, border }: { icon: IconName; k: string; v: string; onPress?: () => void; border?: boolean }) {
  const t = useTheme();
  return (
    <Pressable disabled={!onPress} onPress={() => { tap(); onPress?.(); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderTopWidth: border ? 1 : 0, borderTopColor: t.line }}>
      <Icon name={icon} size={19} color={t.pri} />
      <View style={{ flex: 1 }}>
        <Txt v="small">{k}</Txt>
        <Txt v="bodyStrong">{v}</Txt>
      </View>
      {onPress ? <Icon name="chevron" size={16} color={t.muted} /> : null}
    </Pressable>
  );
}

function FollowAll() {
  const t = useTheme();
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!isEmail(email)) return setMsg({ text: 'Geli iimayl sax ah.', ok: false });
    setBusy(true);
    const { data, error } = await supabase.rpc('follow', { p_email: email.trim(), p_campaign_slug: null });
    setBusy(false);
    if (error) return setMsg({ text: friendly(error), ok: false });
    tap('success');
    setMsg({ text: data === 'horay' ? 'Horeba waad la socotay — mahadsanid.' : `Eeg sanduuqaaga: email xaqiijin ah ayaa loo diray ${email.trim()}.`, ok: true });
    setEmail('');
  };
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: t.goldSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="bell" size={21} color={t.gold} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt v="h3">Hel warka ololayaasha</Txt>
          <Txt v="small">Email kooban marka ceel la qodo, gargaar la qaybiyo ama warbixin la daabaco. Mar kasta waad joojin kartaa.</Txt>
        </View>
      </View>
      <Field label="Iimaylkaaga" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="magac@tusaale.com" />
      <Button title="La soco" icon="bell" loading={busy} onPress={go} />
      {msg ? <Notice tone={msg.ok ? 'ok' : 'bad'} text={msg.text} /> : null}
    </Card>
  );
}
