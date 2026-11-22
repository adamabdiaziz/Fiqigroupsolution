/**
 * Aniga — "me". What it shows depends on who is signed in:
 *   nobody   a green sign-in card, then services, saved items, contact
 *   xubin    their membership card (total given, months paid), their gifts
 *   staff    a card that opens their workspace
 * Rows sit in white cards with coloured icon tiles, grouped by purpose.
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Fonts, Radius } from '@/constants/theme';
import { getOrg, useLoad } from '@/lib/api';
import { SITE } from '@/lib/config';
import { intlPhone, isEmail, money, moneyShort, soDate } from '@/lib/format';
import { loadMember, MONTHS_SO } from '@/lib/member';
import { receipts, saved } from '@/lib/prefs';
import { can, ROLE_LABEL, useSession } from '@/lib/session';
import { friendly, supabase } from '@/lib/supabase';
import { Icon, type IconName } from '@/ui/icon';
import { Avatar, Button, Card, Field, ListRow, Notice, Screen, Skeleton, tap, Txt, useTheme } from '@/ui/kit';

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
      <Txt v="display" style={{ paddingTop: 6 }}>Aniga</Txt>

      {!session ? (
        <View style={{ backgroundColor: t.pri, borderRadius: Radius.xl, borderBottomWidth: 6, borderBottomColor: t.priDeep, padding: 18, gap: 14 }}>
          <View style={{ gap: 4 }}>
            <Text style={{ fontFamily: Fonts.black, fontSize: 23, color: '#FFFFFF' }}>Xubin ama shaqaale?</Text>
            <Text style={{ fontSize: 15.5, lineHeight: 22, color: 'rgba(255,255,255,0.92)' }}>Soo gal si aad u aragto tabarucyadaada iyo xubinnimadaada — ama goobta shaqada.</Text>
          </View>
          <Button title="Soo gal" kind="gold" icon="lock" onPress={() => router.push('/soo-gal')} />
          <Text style={{ fontFamily: Fonts.bold, fontSize: 13, color: 'rgba(255,255,255,0.85)', textAlign: 'center' }}>Deeq, codsi caawimaad iyo wada-hadal looma baahna akoon.</Text>
        </View>
      ) : staff ? (
        <Card style={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar name={profile?.full_name} size={52} />
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="h2">{profile?.full_name}</Txt>
              <Txt v="small" style={{ fontFamily: Fonts.bold }}>{ROLE_LABEL[profile!.role]}</Txt>
            </View>
          </View>
          <Button title="Fur goobta shaqada" icon="grid" onPress={() => router.replace('/maamul')} />
        </Card>
      ) : member ? <Membership pid={profile!.id} name={profile!.full_name} /> : null}

      <Group title="Adeegyada">
        <Row first icon="hand" tint="Caafimaad" title="Codso caawimaad" sub="Caafimaad, aas, cunto, hoy, biyo" onPress={() => router.push('/caawimaad')} />
        <Row icon="people" tint="Hoy" title="Noqo mutadawac" sub="Waqtigaaga iyo xirfaddaada" onPress={() => router.push('/mutadawac')} />
        <Row icon="calc" tint="Cunto" title="Xisaabi zakada" sub="2.5% · nisaabka dahabka" onPress={() => router.push('/zakat')} />
      </Group>

      <Group title="Kaydkayga" note="Waxa ku kaydsan taleefankan oo keliya.">
        {local.saved.length ? local.saved.slice(0, 5).map((s, i) => (
          <Row key={s.slug} first={i === 0} icon="bookmark" tint="Biyo" title={s.title} sub={`La keydiyay ${soDate(s.at)}`} onPress={() => router.push({ pathname: '/olole/[slug]', params: { slug: s.slug } })} />
        )) : <Row first icon="bookmark" tint="Biyo" title="Ololayaasha aan keydiyay" sub="Riix calaamadda keydinta ee bogga ololaha" />}
        {local.receipts.slice(0, 5).map((r) => (
          <Row key={r.token} icon="receipt" tint="Kale" title={`${money(r.amount)} · ${r.title}`} sub={`Rasiid · ${soDate(r.at)}`} onPress={() => router.push({ pathname: '/rasiid/[token]', params: { token: r.token } })} />
        ))}
      </Group>

      <FollowAll />

      <Group title="Nala soo xiriir">
        <Row first icon="chat" tint="Kale" title="Wada-hadal" sub="Fariin u dir kooxda" onPress={() => router.push('/wadahadal')} />
        {org?.phone ? <Row icon="phone" tint="Biyo" title="Wac" sub={org.phone} onPress={() => Linking.openURL(`tel:+${intlPhone(org.phone)}`)} /> : null}
        {org?.whatsapp || org?.phone ? <Row icon="wa" tint="Kale" title="WhatsApp" sub={org?.whatsapp || org?.phone || ''} onPress={() => Linking.openURL(`https://wa.me/${intlPhone(org?.whatsapp || org?.phone)}`)} /> : null}
        <Row icon="globe" tint="Waxbarasho" title="Website-ka" sub={SITE.replace('https://', '')} onPress={() => Linking.openURL(SITE)} />
      </Group>

      <Group title="Ku saabsan">
        <Row first icon="shield" tint="Kale" title="Sida aan u xisaabtanno" sub="Labo qof ayaa ansixiya kharash kasta" onPress={() => Linking.openURL(`${SITE}/xisaabtanka.html`)} />
        <Row icon="lock" tint="Aas" title="Asturnaanta" sub="Xogtaada iyo xuquuqdaada" onPress={() => Linking.openURL(`${SITE}/siyaasadda.html`)} />
        <Row icon="sparkle" tint="Cunto" title="Dib u eeg hordhaca" sub="Bogagga soo dhaweynta" onPress={() => router.push('/ku-soo-dhawoow')} />
      </Group>

      {session ? <Button title="Ka bax" kind="secondary" icon="logout" onPress={signOut} /> : null}
      <Txt v="small" center>Fiqi Group · Garasho Dhaqan iyo Guri Nabaddeed</Txt>
    </Screen>
  );
}

function Membership({ pid, name }: { pid: string; name: string }) {
  const t = useTheme();
  const { data, loading } = useLoad(() => loadMember(pid), [pid]);
  if (loading) return <Skeleton h={200} r={Radius.xl} />;
  const m = data?.member;
  return (
    <Animated.View entering={FadeInDown.duration(260)} style={{ gap: 16 }}>
      <View style={{ backgroundColor: t.pri, borderRadius: Radius.xl, borderBottomWidth: 6, borderBottomColor: t.priDeep, padding: 18, gap: 4 }}>
        <Text style={{ fontFamily: Fonts.heavy, fontSize: 14, color: 'rgba(255,255,255,0.88)' }}>Asc, {name.split(' ')[0]}</Text>
        <Text style={{ fontFamily: Fonts.black, fontSize: 40, color: '#FFFFFF', fontVariant: ['tabular-nums'] }}>{moneyShort(data?.total || 0)}</Text>
        <Text style={{ fontFamily: Fonts.bold, fontSize: 14, color: 'rgba(255,255,255,0.88)' }}>wadarta aad bixisay · {data?.gifts.filter((g) => g.status === 'la helay').length || 0} tabaruc</Text>
        {m ? (
          <View style={{ marginTop: 14, gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
              <Text style={{ fontFamily: Fonts.heavy, color: '#FFFFFF', fontSize: 14 }}>Xubinnimo · {money(m.monthly_amount, m.currency)}/bil</Text>
              <Text style={{ fontFamily: Fonts.black, color: data!.owed ? '#FFD780' : '#BFF0D5', fontSize: 14 }}>{data!.owed ? `${money(data!.owed, m.currency)} ka dambeeya` : 'Waad dhammaystirtay'}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 5 }}>
              {data!.months.map((x) => (
                <View key={x.month} style={{ flex: 1, alignItems: 'center', gap: 4 }}
                  accessibilityLabel={`${MONTHS_SO[Number(x.month.slice(5, 7)) - 1]}: ${x.before ? 'ka hor xubinnimada' : x.paid ? 'la bixiyay' : 'lama bixin'}`}>
                  <View style={{ width: '100%', height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center',
                    backgroundColor: x.before ? 'rgba(255,255,255,0.12)' : x.paid ? '#FFFFFF' : t.goldBright, borderBottomWidth: x.before ? 0 : 3, borderBottomColor: x.paid ? '#BFE6D0' : t.goldDeep }}>
                    {x.paid ? <Icon name="check" size={14} color={t.pri2} width={3} /> : null}
                  </View>
                  <Text style={{ fontFamily: Fonts.bold, color: 'rgba(255,255,255,0.85)', fontSize: 10.5 }}>{MONTHS_SO[Number(x.month.slice(5, 7)) - 1]}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </View>
      {data?.gifts.length ? (
        <Group title="Tabarucyadayda">
          {data.gifts.slice(0, 8).map((g, i) => (
            <Row key={g.id} first={i === 0} icon={g.status === 'la helay' ? 'receipt' : 'clock'} tint={g.status === 'la helay' ? 'Kale' : 'Cunto'} title={`${money(g.amount, g.currency)} · ${data.title[g.campaign_id] || 'Olole'}`}
              sub={`${soDate(g.received_on)} · ${g.status === 'la helay' ? (g.period ? 'Xubinnimo' : g.fund) : 'Ballanqaad'}`}
              onPress={g.receipt_token && g.status === 'la helay' ? () => router.push({ pathname: '/rasiid/[token]', params: { token: g.receipt_token! } }) : undefined} />
          ))}
        </Group>
      ) : <Notice text="Weli tabaruc kuguma xirna akoonkaaga. Marka xisaabiyuhu diiwaan geliyo, halkan ayuu ka muuqanayaa." />}
    </Animated.View>
  );
}

function Group({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Txt v="eyebrow">{title}</Txt>
      <Card pad={0} style={{ paddingHorizontal: 14, paddingVertical: 2 }}>{children}</Card>
      {note ? <Txt v="small">{note}</Txt> : null}
    </View>
  );
}

function Row(p: { icon: IconName; tint: string; title: string; sub?: string; onPress?: () => void; first?: boolean }) {
  return <ListRow icon={p.icon} tint={p.tint} title={p.title} sub={p.sub} first={p.first} onPress={p.onPress} />;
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
    <Card style={{ gap: 12, backgroundColor: t.goldSoft, borderColor: '#F5DFA8' }}>
      <View style={{ gap: 3 }}>
        <Txt v="h3">Hel warka ololayaasha</Txt>
        <Txt v="small" color={t.ink2}>Email kooban marka ceel la qodo ama gargaar la qaybiyo. Mar kasta waad joojin kartaa.</Txt>
      </View>
      <Field label="Iimaylkaaga" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" style={{ backgroundColor: '#FFFFFF' }} />
      <Button title="La soco" kind="gold" icon="bell" small loading={busy} onPress={go} />
      {msg ? <Notice tone={msg.ok ? 'ok' : 'bad'} text={msg.text} /> : null}
    </Card>
  );
}
