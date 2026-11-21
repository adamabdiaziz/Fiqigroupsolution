/**
 * Aniga — "me". What it shows depends on who is signed in:
 *   nobody   services, saved campaigns, receipts on this phone, contact, sign-in
 *   xubin    the same, led by their own membership: gifts, dues, receipts
 *   staff    a card that opens their workspace
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Radius, Space } from '@/constants/theme';
import { getOrg, useLoad } from '@/lib/api';
import { SITE } from '@/lib/config';
import { intlPhone, isEmail, money, moneyShort, soDate } from '@/lib/format';
import { loadMember, MONTHS_SO } from '@/lib/member';
import { receipts, saved } from '@/lib/prefs';
import { can, ROLE_LABEL, useSession } from '@/lib/session';
import { friendly, supabase } from '@/lib/supabase';
import { Aurora } from '@/ui/aurora';
import { Icon, type IconName } from '@/ui/icon';
import { Avatar, Button, Card, Field, Notice, Screen, Skeleton, Tag, tap, Txt, useTheme } from '@/ui/kit';

export default function Me() {
  const { session, profile, signOut } = useSession();
  const [local, setLocal] = useState({ saved: saved.list(), receipts: receipts.list() });
  useFocusEffect(useCallback(() => { setLocal({ saved: saved.list(), receipts: receipts.list() }); }, []));
  const { data: org } = useLoad(getOrg);
  const staff = can.staff(profile);
  const member = !!session && profile?.role === 'xubin';

  return (
    <Screen top>
      <Txt v="display">Aniga</Txt>

      {!session ? (
        <Card style={{ backgroundColor: '#04281C', borderColor: 'transparent', gap: 12, overflow: 'hidden' }}>
          <Aurora preset="emerald" />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="user" size={22} color="#FFC14D" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#fff', fontFamily: 'Spectral_600SemiBold', fontSize: 20 }}>Xubin ama shaqaale?</Text>
              <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 13.5, lineHeight: 19 }}>Soo gal si aad u aragto tabarucyadaada iyo xubinnimadaada — ama goobta shaqada.</Text>
            </View>
          </View>
          <Button title="Soo gal" kind="gold" icon="lock" onPress={() => router.push('/soo-gal')} />
          <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 12, textAlign: 'center' }}>Deeq, codsi caawimaad iyo wada-hadal looma baahna akoon.</Text>
        </Card>
      ) : staff ? (
        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar name={profile?.full_name} size={48} />
            <View style={{ flex: 1 }}>
              <Txt v="h3">{profile?.full_name}</Txt>
              <Tag text={ROLE_LABEL[profile!.role]} tone="gold" />
            </View>
          </View>
          <Button title="Fur goobta shaqada" icon="grid" onPress={() => router.replace('/maamul')} />
        </Card>
      ) : member ? <Membership pid={profile!.id} name={profile!.full_name} /> : null}

      <Section title="Adeegyada">
        <Row icon="hand" title="Codso caawimaad" sub="Caafimaad, aas, cunto, hoy, biyo" onPress={() => router.push('/caawimaad')} />
        <Row icon="people" title="Noqo mutadawac" sub="Waqtigaaga iyo xirfaddaada" onPress={() => router.push('/mutadawac')} />
        <Row icon="calc" title="Xisaabi zakada" sub="2.5% · nisaabka dahabka" onPress={() => router.push('/zakat')} last />
      </Section>

      <Section title="Kaydkayga" note="Waxa ku kaydsan taleefankan oo keliya.">
        {local.saved.length ? local.saved.slice(0, 5).map((s, i) => (
          <Row key={s.slug} icon="bookmark" title={s.title} sub={`La keydiyay ${soDate(s.at)}`} onPress={() => router.push({ pathname: '/olole/[slug]', params: { slug: s.slug } })} last={i === Math.min(4, local.saved.length - 1) && !local.receipts.length} />
        )) : <Row icon="bookmark" title="Ololayaasha aan keydiyay" sub="Riix calaamadda keydinta ee bogga ololaha" last={!local.receipts.length} />}
        {local.receipts.slice(0, 5).map((r, i) => (
          <Row key={r.token} icon="receipt" title={`${money(r.amount)} · ${r.title}`} sub={`Rasiid · ${soDate(r.at)}`} onPress={() => router.push({ pathname: '/rasiid/[token]', params: { token: r.token } })} last={i === Math.min(4, local.receipts.length - 1)} />
        ))}
      </Section>

      <FollowAll />

      <Section title="Nala soo xiriir">
        <Row icon="chat" title="Wada-hadal" sub="Fariin u dir kooxda" onPress={() => router.push('/wadahadal')} />
        {org?.phone ? <Row icon="phone" title="Wac" sub={org.phone} onPress={() => Linking.openURL(`tel:+${intlPhone(org.phone)}`)} /> : null}
        {org?.whatsapp || org?.phone ? <Row icon="wa" title="WhatsApp" sub={org?.whatsapp || org?.phone || ''} onPress={() => Linking.openURL(`https://wa.me/${intlPhone(org?.whatsapp || org?.phone)}`)} /> : null}
        <Row icon="globe" title="Website-ka" sub={SITE.replace('https://', '')} onPress={() => Linking.openURL(SITE)} last />
      </Section>

      <Section title="Ku saabsan">
        <Row icon="shield" title="Sida aan u xisaabtanno" sub="Labo qof ayaa ansixiya kharash kasta" onPress={() => Linking.openURL(`${SITE}/xisaabtanka.html`)} />
        <Row icon="lock" title="Asturnaanta" sub="Xogtaada iyo xuquuqdaada" onPress={() => Linking.openURL(`${SITE}/siyaasadda.html`)} />
        <Row icon="sparkle" title="Dib u eeg hordhaca" sub="Bogagga soo dhaweynta" onPress={() => router.push('/ku-soo-dhawoow')} last />
      </Section>

      {session ? <Button title="Ka bax" kind="ghost" icon="logout" onPress={signOut} /> : null}
      <Txt v="small" center>Fiqi Group · Garasho Dhaqan iyo Guri Nabaddeed</Txt>
    </Screen>
  );
}

function Membership({ pid, name }: { pid: string; name: string }) {
  const { data, loading } = useLoad(() => loadMember(pid), [pid]);
  if (loading) return <Skeleton h={220} r={22} />;
  const m = data?.member;
  return (
    <Animated.View entering={FadeInDown} style={{ gap: 12 }}>
      <Card style={{ backgroundColor: '#04281C', borderColor: 'transparent', overflow: 'hidden' }}>
        <Aurora preset="ocean" />
        <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12.5, fontWeight: '700' }}>Asc, {name.split(' ')[0]}</Text>
        <Text style={{ color: '#fff', fontFamily: 'Spectral_600SemiBold', fontSize: 36, marginTop: 4 }}>{moneyShort(data?.total || 0)}</Text>
        <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13.5 }}>wadarta aad bixisay · {data?.gifts.filter((g) => g.status === 'la helay').length || 0} tabaruc</Text>
        {m ? (
          <View style={{ marginTop: 16, gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: '#fff', fontWeight: '700' }}>Xubinnimada · {money(m.monthly_amount, m.currency)} bishii</Text>
              <Text style={{ color: data!.owed ? '#FFC14D' : '#9FD9BE', fontWeight: '700' }}>{data!.owed ? `${money(data!.owed, m.currency)} ka dambeeya` : 'Waad dhammaystirtay'}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {data!.months.map((x) => (
                <View key={x.month} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                  <View style={{ width: '100%', height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center',
                    backgroundColor: x.before ? 'rgba(255,255,255,0.05)' : x.paid ? '#2F8F62' : 'rgba(255,193,77,0.28)' }}>
                    {x.paid ? <Icon name="check" size={14} color="#fff" width={2.4} /> : null}
                  </View>
                  <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 10.5 }}>{MONTHS_SO[Number(x.month.slice(5, 7)) - 1]}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </Card>
      {data?.gifts.length ? (
        <Section title="Tabarucyadayda">
          {data.gifts.slice(0, 8).map((g, i) => (
            <Row key={g.id} icon={g.status === 'la helay' ? 'heart' : 'clock'} title={`${money(g.amount, g.currency)} · ${data.title[g.campaign_id] || 'Olole'}`}
              sub={`${soDate(g.received_on)} · ${g.status === 'la helay' ? (g.period ? 'Xubinnimo' : g.fund) : 'Ballanqaad'}`}
              onPress={g.receipt_token && g.status === 'la helay' ? () => router.push({ pathname: '/rasiid/[token]', params: { token: g.receipt_token! } }) : undefined}
              last={i === Math.min(7, data.gifts.length - 1)} />
          ))}
        </Section>
      ) : <Notice text="Weli tabaruc kuguma xirna akoonkaaga. Marka xisaabiyuhu diiwaan geliyo, halkan ayuu ka muuqanayaa." />}
    </Animated.View>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Txt v="eyebrow">{title}</Txt>
      <View style={{ borderRadius: Radius.lg, borderWidth: 1, borderColor: t.line, backgroundColor: t.surface, overflow: 'hidden' }}>{children}</View>
      {note ? <Txt v="small">{note}</Txt> : null}
    </View>
  );
}

function Row({ icon, title, sub, onPress, last }: { icon: IconName; title: string; sub?: string; onPress?: () => void; last?: boolean }) {
  const t = useTheme();
  return (
    <Pressable disabled={!onPress} onPress={() => { tap(); onPress?.(); }} accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: Space.lg, paddingVertical: 13,
        backgroundColor: pressed ? t.surface2 : 'transparent', borderBottomWidth: last ? 0 : 1, borderBottomColor: t.line })}>
      <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: t.priSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={18} color={t.pri} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '700', color: t.ink }}>{title}</Text>
        {sub ? <Text numberOfLines={1} style={{ fontSize: 12.5, color: t.muted, marginTop: 1 }}>{sub}</Text> : null}
      </View>
      {onPress ? <Icon name="chevron" size={16} color={t.muted} /> : null}
    </Pressable>
  );
}

function FollowAll() {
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
    <Card style={{ gap: 12 }}>
      <Txt v="h3">Hel warka ololayaasha</Txt>
      <Txt v="small">Email kooban marka ceel la qodo ama gargaar la qaybiyo. Mar kasta waad joojin kartaa.</Txt>
      <Field label="Iimaylkaaga" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <Button title="La soco" icon="bell" small loading={busy} onPress={go} />
      {msg ? <Notice tone={msg.ok ? 'ok' : 'bad'} text={msg.text} /> : null}
    </Card>
  );
}
