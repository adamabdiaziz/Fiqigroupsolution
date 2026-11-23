/**
 * Aniga — "me". What it shows depends on who is signed in:
 *   nobody   a short invitation to join, then the same services
 *   xubin    total given, months paid, their gifts
 *   staff    their name and a button to their workspace
 * Then plain rows grouped by purpose: services, saved, contact, about.
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Radius } from '@/constants/theme';
import { getOrg, useLoad } from '@/lib/api';
import { SITE } from '@/lib/config';
import { intlPhone, isEmail, money, moneyShort, soDate } from '@/lib/format';
import { loadMember, MONTHS_SO } from '@/lib/member';
import { receipts, saved } from '@/lib/prefs';
import { can, ROLE_LABEL, useSession } from '@/lib/session';
import { friendly, supabase } from '@/lib/supabase';
import { Icon, type IconName } from '@/ui/icon';
import { Avatar, Button, Field, ListRow, Notice, Screen, Skeleton, tap, Txt, useTheme } from '@/ui/kit';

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
      {!session ? (
        <View style={{ gap: 16, paddingTop: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: t.surface2, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="user" size={26} color={t.ink2} width={1.7} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="h2">Ku biir Fiqi Group</Txt>
              <Txt v="small">Tabarucyadaada, rasiidyada iyo wada-hadalka — meel keliya.</Txt>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Samee akoon" full={false} style={{ flex: 1 }} onPress={() => router.push({ pathname: '/soo-gal', params: { mode: 'signup' } })} />
            <Button title="Soo gal" kind="secondary" full={false} style={{ flex: 1 }} onPress={() => router.push('/soo-gal')} />
          </View>
        </View>
      ) : staff ? (
        <View style={{ gap: 16, paddingTop: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Avatar name={profile?.full_name} size={56} />
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="h2">{profile?.full_name}</Txt>
              <Txt v="small">{ROLE_LABEL[profile!.role]}</Txt>
            </View>
          </View>
          <Button title="Fur goobta shaqada" icon="grid" onPress={() => router.replace('/maamul')} />
        </View>
      ) : member ? <Membership pid={profile!.id} name={profile!.full_name} /> : null}

      <Group title="Adeegyada">
        <Row first icon="hand" title="Codso caawimaad" sub="Caafimaad, aas, cunto, hoy, biyo" onPress={() => router.push('/caawimaad')} />
        <Row icon="people" title="Noqo mutadawac" onPress={() => router.push('/mutadawac')} />
        <Row icon="calc" title="Xisaabi zakada" onPress={() => router.push('/zakat')} />
      </Group>

      <Group title="Kaydkayga">
        {local.saved.length ? local.saved.slice(0, 5).map((s, i) => (
          <Row key={s.slug} first={i === 0} icon="bookmark" title={s.title} sub={`La keydiyay ${soDate(s.at)}`} onPress={() => router.push({ pathname: '/olole/[slug]', params: { slug: s.slug } })} />
        )) : <Row first icon="bookmark" title="Ololayaasha aan keydiyay" sub="Riix calaamadda keydinta ee bogga ololaha" />}
        {local.receipts.slice(0, 5).map((r) => (
          <Row key={r.token} icon="receipt" title={`${money(r.amount)} · ${r.title}`} sub={`Rasiid · ${soDate(r.at)}`} onPress={() => router.push({ pathname: '/rasiid/[token]', params: { token: r.token } })} />
        ))}
      </Group>

      <Group title="Nala soo xiriir">
        <Row first icon="chat" title="Wada-hadal" onPress={() => router.push('/wadahadal')} />
        {org?.phone ? <Row icon="phone" title="Wac" sub={org.phone} onPress={() => Linking.openURL(`tel:+${intlPhone(org.phone)}`)} /> : null}
        {org?.whatsapp || org?.phone ? <Row icon="wa" title="WhatsApp" sub={org?.whatsapp || org?.phone || ''} onPress={() => Linking.openURL(`https://wa.me/${intlPhone(org?.whatsapp || org?.phone)}`)} /> : null}
        <FollowRow email0={session?.user.email || ''} />
      </Group>

      <Group title="Ku saabsan">
        <Row first icon="shield" title="Sida aan u xisaabtanno" onPress={() => Linking.openURL(`${SITE}/xisaabtanka.html`)} />
        <Row icon="lock" title="Asturnaanta" onPress={() => Linking.openURL(`${SITE}/siyaasadda.html`)} />
        <Row icon="globe" title="Website-ka" sub={SITE.replace('https://', '')} onPress={() => Linking.openURL(SITE)} />
        <Row icon="sparkle" title="Dib u eeg hordhaca" onPress={() => router.push('/ku-soo-dhawoow')} />
      </Group>

      {session ? <Button title="Ka bax" kind="ghost" icon="logout" onPress={signOut} /> : null}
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
      <View style={{ gap: 4 }}>
        <Text style={{ fontWeight: '700', fontSize: 14, color: t.pri2 }}>Asc, {name.split(' ')[0]}</Text>
        <Text style={{ fontWeight: '800', fontSize: 38, color: t.ink, fontVariant: ['tabular-nums'] }}>{moneyShort(data?.total || 0)}</Text>
        <Text style={{ fontWeight: '600', fontSize: 14, color: t.muted }}>wadarta aad bixisay · {data?.gifts.filter((g) => g.status === 'la helay').length || 0} tabaruc</Text>
        {m ? (
          <View style={{ marginTop: 14, gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
              <Text style={{ fontWeight: '700', color: t.ink, fontSize: 14 }}>Xubinnimo · {money(m.monthly_amount, m.currency)}/bil</Text>
              <Text style={{ fontWeight: '800', color: data!.owed ? t.bad : t.pri2, fontSize: 14 }}>{data!.owed ? `${money(data!.owed, m.currency)} ka dambeeya` : 'Waad dhammaystirtay'}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 5 }}>
              {data!.months.map((x) => (
                <View key={x.month} style={{ flex: 1, alignItems: 'center', gap: 4 }}
                  accessibilityLabel={`${MONTHS_SO[Number(x.month.slice(5, 7)) - 1]}: ${x.before ? 'ka hor xubinnimada' : x.paid ? 'la bixiyay' : 'lama bixin'}`}>
                  <View style={{ width: '100%', height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center',
                    backgroundColor: x.before ? 'transparent' : x.paid ? t.pri : '#FFFFFF', borderWidth: x.paid ? 0 : 1.5, borderColor: x.before ? t.line : '#F2B8BC' }}>
                    {x.paid ? <Icon name="check" size={14} color="#FFFFFF" width={3} /> : null}
                  </View>
                  <Text style={{ fontWeight: '600', color: t.muted, fontSize: 10.5 }}>{MONTHS_SO[Number(x.month.slice(5, 7)) - 1]}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </View>
      {data?.gifts.length ? (
        <Group title="Tabarucyadayda">
          {data.gifts.slice(0, 8).map((g, i) => (
            <Row key={g.id} first={i === 0} icon={g.status === 'la helay' ? 'receipt' : 'clock'} title={`${money(g.amount, g.currency)} · ${data.title[g.campaign_id] || 'Olole'}`}
              sub={`${soDate(g.received_on)} · ${g.status === 'la helay' ? (g.period ? 'Xubinnimo' : g.fund) : 'Ballanqaad'}`}
              onPress={g.receipt_token && g.status === 'la helay' ? () => router.push({ pathname: '/rasiid/[token]', params: { token: g.receipt_token! } }) : undefined} />
          ))}
        </Group>
      ) : <Notice text="Weli tabaruc kuguma xirna akoonkaaga. Marka xisaabiyuhu diiwaan geliyo, halkan ayuu ka muuqanayaa." />}
    </Animated.View>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 2 }}>
      <Txt v="eyebrow">{title}</Txt>
      <View>{children}</View>
    </View>
  );
}

function Row(p: { icon: IconName; title: string; sub?: string; onPress?: () => void; first?: boolean }) {
  return <ListRow icon={p.icon} title={p.title} sub={p.sub} first={p.first} onPress={p.onPress} />;
}

/** "La soco warka": a row that opens an email field (prefilled when signed in). */
function FollowRow({ email0 }: { email0: string }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(email0);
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
  };
  return (
    <>
      <Row icon="bell" title="La soco warka" sub="Email kooban marka ceel la qodo ama gargaar la qaybiyo" onPress={() => setOpen((v) => !v)} />
      {open ? (
        <View style={{ gap: 10, paddingBottom: 12, paddingLeft: 38 }}>
          <Field label="Iimaylkaaga" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
          <Button title="La soco" kind="secondary" icon="bell" small loading={busy} onPress={go} />
          {msg ? <Notice tone={msg.ok ? 'ok' : 'bad'} text={msg.text} /> : null}
        </View>
      ) : null}
    </>
  );
}
