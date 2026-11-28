/**
 * Aniga — "me". What it shows depends on who is signed in:
 *   nobody   a short invitation to join, then the same services
 *   xubin    total given, months paid, their gifts
 *   staff    their name and a button to their workspace
 * Then plain rows grouped by purpose: services, saved, contact, about.
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Radius } from '@/constants/theme';
import { getOrg, useLoad } from '@/lib/api';
import { SITE } from '@/lib/config';
import { intlPhone, isEmail, money, moneyShort, soDate } from '@/lib/format';
import { loadMember, MONTHS_SO } from '@/lib/member';
import { receipts, saved } from '@/lib/prefs';
import { can, ROLE_LABEL, useSession } from '@/lib/session';
import { contactFor, dialOf, flag, nameOf, useCountry } from '@/lib/country';
import { friendly, supabase } from '@/lib/supabase';
import { tr } from '@/lib/i18n';
import { Icon, type IconName } from '@/ui/icon';
import { Avatar, Button, Field, ListRow, Notice, Screen, Skeleton, tap, Txt, useTheme } from '@/ui/kit';

export default function Me() {
  const t = useTheme();
  const { session, profile, signOut } = useSession();
  const [local, setLocal] = useState({ saved: saved.list(), receipts: receipts.list() });
  useFocusEffect(useCallback(() => { setLocal({ saved: saved.list(), receipts: receipts.list() }); }, []));
  const { data: org } = useLoad(getOrg);
  // The contact person / numbers of the person's country, head office's otherwise.
  const { code, settled, countries, info } = useCountry();
  const k = contactFor(org, info);
  const dial = dialOf(info?.phone || info?.whatsapp ? code : 'SO', countries);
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
              <Txt v="h2">{tr('Ku biir Fiqi Group', 'Join Fiqi Group')}</Txt>
              <Txt v="small">{tr('Tabarucyadaada, rasiidyada iyo wada-hadalka — meel keliya.', 'Your gifts, receipts and chat — in one place.')}</Txt>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title={tr('Samee akoon', 'Create account')} full={false} style={{ flex: 1 }} onPress={() => router.push({ pathname: '/soo-gal', params: { mode: 'signup' } })} />
            <Button title={tr('Soo gal', 'Sign in')} kind="secondary" full={false} style={{ flex: 1 }} onPress={() => router.push('/soo-gal')} />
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
          <Button title={tr('Fur goobta shaqada', 'Open workspace')} icon="grid" onPress={() => router.replace('/maamul')} />
        </View>
      ) : member ? <Membership pid={profile!.id} name={profile!.full_name} /> : null}

      <Group title={tr('Dalkaaga', 'Your country')}>
        <Pressable onPress={() => { tap(); router.push('/dalka'); }} accessibilityRole="button" accessibilityLabel={tr('Dalkaaga — beddel', 'Your country — change')}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56, opacity: pressed ? 0.55 : 1 })}>
          <Text style={{ fontSize: 22 }}>{flag(settled ? code : null)}</Text>
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={{ fontSize: 16, color: t.ink }}>{settled ? nameOf(code, countries) : tr('Dooro dalkaaga', 'Choose your country')}</Text>
            <Text style={{ fontSize: 13.5, color: t.muted }}>{tr('Hababka deeqda, lambarrada iyo ololeyaasha dalkaaga', 'Ways to give, numbers and campaigns for your country')}</Text>
          </View>
          <Icon name="chevron" size={16} color={t.muted} width={1.8} />
        </Pressable>
      </Group>

      <Group title={tr('Adeegyada', 'Services')}>
        <Row first icon="hand" title={tr('Codso caawimaad', 'Ask for help')} sub={tr('Caafimaad, aas, cunto, hoy, biyo', 'Health, funerals, food, shelter, water')} onPress={() => router.push('/caawimaad')} />
        <Row icon="people" title={tr('Noqo mutadawac', 'Volunteer')} onPress={() => router.push('/mutadawac')} />
        <Row icon="calc" title={tr('Xisaabi zakada', 'Zakat calculator')} onPress={() => router.push('/zakat')} />
      </Group>

      <Group title={tr('Saamaynta iyo ogeysiisyada', 'Impact and notifications')}>
        <Row first icon="sparkle" title={tr('Saamaynta deeqdayda', 'My impact')} sub={tr('Ololayaasha aan taageeray iyo waxa lacagtaydu qabatay', 'Campaigns I backed and what my money did')} onPress={() => router.push('/saamayn')} />
        <Row icon="bell" title={tr('Ogeysiisyada', 'Notifications')} sub={tr('Wararka ololayaasha, codsigayga, fariimaha', 'Campaign news, my request, messages')} onPress={() => router.push('/ogeysiisyada')} />
        <Row icon="heart" title={tr('Qorshaha deeqda', 'Giving plan')} sub={tr('Xasuusin bil walba, Jimce ama Ramadaan', 'Reminders monthly, on Fridays or in Ramadan')} onPress={() => router.push('/qorshe')} />
        <Row icon="calendar" title={tr('Munaasabadaha', 'Events')} sub={tr('Kulamada iyo munaasabadaha bulshada', 'Community meetings and events')} onPress={() => router.push('/munaasabado')} />
        <Row icon="globe" title={tr('Luqadda · Language', 'Language · Luqadda')} sub={tr('Soomaali', 'English')} onPress={() => router.push('/luqadda')} />
      </Group>

      <Group title={tr('Kaydkayga', 'Saved')}>
        {local.saved.length ? local.saved.slice(0, 5).map((s, i) => (
          <Row key={s.slug} first={i === 0} icon="bookmark" title={s.title} sub={`La keydiyay ${soDate(s.at)}`} onPress={() => router.push({ pathname: '/olole/[slug]', params: { slug: s.slug } })} />
        )) : <Row first icon="bookmark" title={tr('Ololayaasha aan keydiyay', 'Campaigns I saved')} sub={tr('Riix calaamadda keydinta ee bogga ololaha', 'Tap the bookmark on a campaign page')} />}
        {local.receipts.slice(0, 5).map((r) => (
          <Row key={r.token} icon="receipt" title={`${money(r.amount)} · ${r.title}`} sub={`Rasiid · ${soDate(r.at)}`} onPress={() => router.push({ pathname: '/rasiid/[token]', params: { token: r.token } })} />
        ))}
      </Group>

      <Group title={tr('Nala soo xiriir', 'Contact us')}>
        <Row first icon="chat" title={tr('Wada-hadal', 'Chat')} onPress={() => router.push('/wadahadal')} />
        {k.contact_name ? <Row icon="user" title={k.contact_name} sub={`Xiriirka ${nameOf(code, countries)}`} /> : null}
        {k.phone ? <Row icon="phone" title={tr('Wac', 'Call')} sub={k.phone} onPress={() => Linking.openURL(`tel:+${intlPhone(k.phone, dial)}`)} /> : null}
        {k.whatsapp ? <Row icon="wa" title="WhatsApp" sub={k.whatsapp} onPress={() => Linking.openURL(`https://wa.me/${intlPhone(k.whatsapp, dial)}`)} /> : null}
        <FollowRow email0={session?.user.email || ''} />
      </Group>

      <Group title={tr('Ku saabsan', 'About')}>
        <Row first icon="shield" title={tr('Sida aan u xisaabtanno', 'How we stay accountable')} onPress={() => Linking.openURL(`${SITE}/xisaabtanka.html`)} />
        <Row icon="lock" title={tr('Asturnaanta', 'Privacy')} onPress={() => Linking.openURL(`${SITE}/siyaasadda.html`)} />
        <Row icon="globe" title={tr('Website-ka', 'Website')} sub={SITE.replace('https://', '')} onPress={() => Linking.openURL(SITE)} />
        <Row icon="sparkle" title={tr('Dib u eeg hordhaca', 'See the introduction again')} onPress={() => router.push('/ku-soo-dhawoow')} />
      </Group>

      {session ? (
        <Group title={tr('Akoonkayga', 'My account')}>
          <Row first icon="lock" title={tr('Xogtayda iyo tirtirka akoonka', 'My data and account deletion')} sub={tr('Soo deji xogtaada ama tirtir akoonkaaga', 'Download your data or delete your account')} onPress={() => router.push('/akoonkayga')} />
        </Group>
      ) : null}

      {session ? <Button title={tr('Ka bax', 'Sign out')} kind="ghost" icon="logout" onPress={signOut} /> : null}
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
        <Group title={tr('Tabarucyadayda', 'My gifts')}>
          {data.gifts.slice(0, 8).map((g, i) => (
            <Row key={g.id} first={i === 0} icon={g.status === 'la helay' ? 'receipt' : 'clock'} title={`${money(g.amount, g.currency)} · ${data.title[g.campaign_id] || 'Olole'}`}
              sub={`${soDate(g.received_on)} · ${g.status === 'la helay' ? (g.period ? 'Xubinnimo' : g.fund) : 'Ballanqaad'}`}
              onPress={g.receipt_token && g.status === 'la helay' ? () => router.push({ pathname: '/rasiid/[token]', params: { token: g.receipt_token! } }) : undefined} />
          ))}
        </Group>
      ) : <Notice text={tr('Weli tabaruc kuguma xirna akoonkaaga. Marka xisaabiyuhu diiwaan geliyo, halkan ayuu ka muuqanayaa.', 'No gifts are linked to your account yet. When the treasurer records one, it shows here.')} />}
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
    if (!isEmail(email)) return setMsg({ text: tr('Geli iimayl sax ah.', 'Enter a valid email.'), ok: false });
    setBusy(true);
    const { data, error } = await supabase.rpc('follow', { p_email: email.trim(), p_campaign_slug: null });
    setBusy(false);
    if (error) return setMsg({ text: friendly(error), ok: false });
    tap('success');
    setMsg({ text: data === 'horay' ? tr('Horeba waad la socotay.', 'You were already following.') : `Eeg sanduuqaaga: email xaqiijin ah ayaa loo diray ${email.trim()}.`, ok: true });
  };
  return (
    <>
      <Row icon="bell" title={tr('La soco warka', 'Follow the news')} sub={tr('Email kooban marka ceel la qodo ama gargaar la qaybiyo', 'A short email when a well is dug or aid is delivered')} onPress={() => setOpen((v) => !v)} />
      {open ? (
        <View style={{ gap: 10, paddingBottom: 12, paddingLeft: 38 }}>
          <Field label={tr('Iimaylkaaga', 'Your email')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
          <Button title={tr('La soco', 'Follow')} kind="secondary" icon="bell" small loading={busy} onPress={go} />
          {msg ? <Notice tone={msg.ok ? 'ok' : 'bad'} text={msg.text} /> : null}
        </View>
      ) : null}
    </>
  );
}
