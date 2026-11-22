/**
 * Aniga — "me". What it shows depends on who is signed in:
 *   nobody   services, saved campaigns, receipts on this phone, contact, sign-in
 *   xubin    the same, led by their own membership: gifts, dues, receipts
 *   staff    a line that opens their workspace
 * Set like a settings page: labelled sections of plain rows and hairlines.
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Space } from '@/constants/theme';
import { getOrg, useLoad } from '@/lib/api';
import { SITE } from '@/lib/config';
import { intlPhone, isEmail, money, moneyShort, soDate } from '@/lib/format';
import { loadMember, MONTHS_SO } from '@/lib/member';
import { receipts, saved } from '@/lib/prefs';
import { can, ROLE_LABEL, useSession } from '@/lib/session';
import { friendly, supabase } from '@/lib/supabase';
import { Icon, type IconName } from '@/ui/icon';
import { Avatar, Button, Field, hair, Notice, Screen, Skeleton, tap, Txt, useTheme } from '@/ui/kit';

export default function Me() {
  const t = useTheme();
  const { session, profile, signOut } = useSession();
  const [local, setLocal] = useState({ saved: saved.list(), receipts: receipts.list() });
  useFocusEffect(useCallback(() => { setLocal({ saved: saved.list(), receipts: receipts.list() }); }, []));
  const { data: org } = useLoad(getOrg);
  const staff = can.staff(profile);
  const member = !!session && profile?.role === 'xubin';

  return (
    <Screen top>
      <Txt v="display" style={{ paddingTop: 8 }}>Aniga</Txt>

      {!session ? (
        <View style={{ gap: 12 }}>
          <Txt v="h2">Xubin ama shaqaale?</Txt>
          <Txt>Soo gal si aad u aragto tabarucyadaada iyo xubinnimadaada — ama goobta shaqada.</Txt>
          <Button title="Soo gal" full={false} style={{ minWidth: 150 }} onPress={() => router.push('/soo-gal')} />
          <Txt v="small">Deeq, codsi caawimaad iyo wada-hadal looma baahna akoon.</Txt>
        </View>
      ) : staff ? (
        <View style={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Avatar name={profile?.full_name} size={52} />
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="h2">{profile?.full_name}</Txt>
              <Txt v="small">{ROLE_LABEL[profile!.role]}</Txt>
            </View>
          </View>
          <Button title="Fur goobta shaqada" full={false} style={{ minWidth: 190 }} onPress={() => router.replace('/maamul')} />
        </View>
      ) : member ? <Membership pid={profile!.id} name={profile!.full_name} /> : null}

      <Section title="Adeegyada">
        <Row first icon="hand" title="Codso caawimaad" sub="Caafimaad, aas, cunto, hoy, biyo" onPress={() => router.push('/caawimaad')} />
        <Row icon="people" title="Noqo mutadawac" sub="Waqtigaaga iyo xirfaddaada" onPress={() => router.push('/mutadawac')} />
        <Row icon="calc" title="Xisaabi zakada" sub="2.5% · nisaabka dahabka" onPress={() => router.push('/zakat')} />
      </Section>

      <Section title="Kaydkayga" note="Waxa ku kaydsan taleefankan oo keliya.">
        {local.saved.length ? local.saved.slice(0, 5).map((s, i) => (
          <Row key={s.slug} first={i === 0} icon="bookmark" title={s.title} sub={`La keydiyay ${soDate(s.at)}`} onPress={() => router.push({ pathname: '/olole/[slug]', params: { slug: s.slug } })} />
        )) : <Row first icon="bookmark" title="Ololayaasha aan keydiyay" sub="Riix calaamadda keydinta ee bogga ololaha" />}
        {local.receipts.slice(0, 5).map((r) => (
          <Row key={r.token} icon="receipt" title={`${money(r.amount)} · ${r.title}`} sub={`Rasiid · ${soDate(r.at)}`} onPress={() => router.push({ pathname: '/rasiid/[token]', params: { token: r.token } })} />
        ))}
      </Section>

      <FollowAll />

      <Section title="Nala soo xiriir">
        <Row first icon="chat" title="Wada-hadal" sub="Fariin u dir kooxda" onPress={() => router.push('/wadahadal')} />
        {org?.phone ? <Row icon="phone" title="Wac" sub={org.phone} onPress={() => Linking.openURL(`tel:+${intlPhone(org.phone)}`)} /> : null}
        {org?.whatsapp || org?.phone ? <Row icon="wa" title="WhatsApp" sub={org?.whatsapp || org?.phone || ''} onPress={() => Linking.openURL(`https://wa.me/${intlPhone(org?.whatsapp || org?.phone)}`)} /> : null}
        <Row icon="globe" title="Website-ka" sub={SITE.replace('https://', '')} onPress={() => Linking.openURL(SITE)} />
      </Section>

      <Section title="Ku saabsan">
        <Row first icon="shield" title="Sida aan u xisaabtanno" sub="Labo qof ayaa ansixiya kharash kasta" onPress={() => Linking.openURL(`${SITE}/xisaabtanka.html`)} />
        <Row icon="lock" title="Asturnaanta" sub="Xogtaada iyo xuquuqdaada" onPress={() => Linking.openURL(`${SITE}/siyaasadda.html`)} />
        <Row icon="sparkle" title="Dib u eeg hordhaca" sub="Bogagga soo dhaweynta" onPress={() => router.push('/ku-soo-dhawoow')} />
      </Section>

      {session ? <Button title="Ka bax" kind="ghost" full={false} onPress={signOut} /> : null}
      <Text style={{ fontSize: 12.5, color: t.muted, borderTopWidth: hair, borderTopColor: t.line2, paddingTop: 12 }}>Fiqi Group · Garasho Dhaqan iyo Guri Nabaddeed</Text>
    </Screen>
  );
}

function Membership({ pid, name }: { pid: string; name: string }) {
  const t = useTheme();
  const { data, loading } = useLoad(() => loadMember(pid), [pid]);
  if (loading) return <Skeleton h={180} />;
  const m = data?.member;
  return (
    <Animated.View entering={FadeIn.duration(240)} style={{ gap: Space.xl }}>
      <View style={{ gap: 2 }}>
        <Txt v="small">Asc, {name.split(' ')[0]}</Txt>
        <Txt v="numBig">{moneyShort(data?.total || 0)}</Txt>
        <Txt v="small">wadarta aad bixisay · {data?.gifts.filter((g) => g.status === 'la helay').length || 0} tabaruc</Txt>
      </View>
      {m ? (
        <View style={{ gap: 10, borderTopWidth: hair, borderTopColor: t.line2, paddingTop: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
            <Text style={{ color: t.ink, fontSize: 15 }}>Xubinnimada · {money(m.monthly_amount, m.currency)} bishii</Text>
            <Text style={{ color: data!.owed ? t.bad : t.ok, fontSize: 14 }}>{data!.owed ? `${money(data!.owed, m.currency)} ka dambeeya` : 'Waad dhammaystirtay'}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 5 }}>
            {data!.months.map((x) => (
              <View key={x.month} style={{ flex: 1, alignItems: 'center', gap: 5 }}
                accessibilityLabel={`${MONTHS_SO[Number(x.month.slice(5, 7)) - 1]}: ${x.before ? 'ka hor xubinnimada' : x.paid ? 'la bixiyay' : 'lama bixin'}`}>
                <View style={{ width: '100%', height: 22, borderRadius: 2,
                  backgroundColor: x.before ? 'transparent' : x.paid ? t.priBright : 'transparent',
                  borderWidth: x.paid ? 0 : 1, borderColor: x.before ? t.line : t.bad, borderStyle: x.before ? 'dashed' : 'solid' }} />
                <Text style={{ color: t.muted, fontSize: 10.5 }}>{MONTHS_SO[Number(x.month.slice(5, 7)) - 1]}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {data?.gifts.length ? (
        <Section title="Tabarucyadayda">
          {data.gifts.slice(0, 8).map((g, i) => (
            <Row key={g.id} first={i === 0} icon={g.status === 'la helay' ? 'receipt' : 'clock'} title={`${money(g.amount, g.currency)} · ${data.title[g.campaign_id] || 'Olole'}`}
              sub={`${soDate(g.received_on)} · ${g.status === 'la helay' ? (g.period ? 'Xubinnimo' : g.fund) : 'Ballanqaad'}`}
              onPress={g.receipt_token && g.status === 'la helay' ? () => router.push({ pathname: '/rasiid/[token]', params: { token: g.receipt_token! } }) : undefined} />
          ))}
        </Section>
      ) : <Notice text="Weli tabaruc kuguma xirna akoonkaaga. Marka xisaabiyuhu diiwaan geliyo, halkan ayuu ka muuqanayaa." />}
    </Animated.View>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <View style={{ borderTopWidth: hair, borderTopColor: t.line2, paddingTop: 12 }}><Txt v="eyebrow">{title}</Txt></View>
      <View>{children}</View>
      {note ? <Txt v="small">{note}</Txt> : null}
    </View>
  );
}

function Row({ icon, title, sub, onPress, first }: { icon: IconName; title: string; sub?: string; onPress?: () => void; first?: boolean }) {
  const t = useTheme();
  return (
    <Pressable disabled={!onPress} onPress={() => { tap(); onPress?.(); }} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={title}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 13, opacity: pressed ? 0.6 : 1,
        borderTopWidth: first ? 0 : hair, borderTopColor: t.line })}>
      <Icon name={icon} size={20} color={t.ink2} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: 16, color: t.ink }}>{title}</Text>
        {sub ? <Text numberOfLines={1} style={{ fontSize: 13.5, color: t.muted, marginTop: 1 }}>{sub}</Text> : null}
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
    setMsg({ text: data === 'horay' ? 'Horeba waad la socotay.' : `Eeg sanduuqaaga: email xaqiijin ah ayaa loo diray ${email.trim()}.`, ok: true });
    setEmail('');
  };
  return (
    <View style={{ gap: 12, borderTopWidth: hair, borderTopColor: t.line2, paddingTop: 12 }}>
      <Txt v="eyebrow">Warka</Txt>
      <View style={{ gap: 4 }}>
        <Txt v="h3">Hel warka ololayaasha</Txt>
        <Txt v="small">Email kooban marka ceel la qodo ama gargaar la qaybiyo. Mar kasta waad joojin kartaa.</Txt>
      </View>
      <Field label="Iimaylkaaga" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <Button title="La soco" kind="secondary" full={false} small loading={busy} onPress={go} />
      {msg ? <Notice tone={msg.ok ? 'ok' : 'bad'} text={msg.text} /> : null}
    </View>
  );
}

