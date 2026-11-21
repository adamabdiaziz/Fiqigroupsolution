/**
 * Portal — the staff desk in your pocket: sign in (with the 6-digit code),
 * then what is waiting: expenses to approve, new help requests and
 * follow-ups, new volunteers. Everything else stays on the full web portal.
 */
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Radius } from '@/constants/theme';
import { useLoad } from '@/lib/api';
import { SITE } from '@/lib/config';
import { ago, intlPhone, money, soDate, today } from '@/lib/format';
import { can, ROLE_LABEL, useSession } from '@/lib/session';
import { CASE_STATUS, loadDesk, needName } from '@/lib/staff';
import { Icon, type IconName } from '@/ui/icon';
import { Avatar, Button, Card, Empty, Field, Notice, Screen, Segmented, Skeleton, Tag, tap, Txt, useTheme } from '@/ui/kit';

export default function Portal() {
  const { ready, session, needsCode, profile } = useSession();
  if (!ready) return <Screen top><Skeleton h={180} r={22} /><Skeleton h={60} /></Screen>;
  if (!session) return <SignIn />;
  if (needsCode) return <Code />;
  if (!can.staff(profile)) return <NotStaff />;
  return <Desk />;
}

/* --------------------------------------------------------------- sign in */
function Hero({ title, text }: { title: string; text: string }) {
  return (
    <View style={{ borderRadius: Radius.xl, overflow: 'hidden', height: 210 }}>
      <Image source={require('@/assets/images/photos/about.webp')} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} contentFit="cover" />
      <LinearGradient colors={['rgba(14,28,23,0.35)', 'rgba(14,28,23,0.92)']} style={{ position: 'absolute', inset: 0 }} />
      <View style={{ flex: 1, justifyContent: 'flex-end', padding: 20, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="shield" size={18} color="#E8C987" />
          <Text style={{ color: '#E8C987', fontSize: 11.5, fontWeight: '800', letterSpacing: 1.4, textTransform: 'uppercase' }}>Portalka shaqaalaha</Text>
        </View>
        <Text style={{ color: '#fff', fontFamily: 'Spectral_600SemiBold', fontSize: 28 }}>{title}</Text>
        <Text style={{ color: 'rgba(255,255,255,0.78)', fontSize: 14, lineHeight: 20 }}>{text}</Text>
      </View>
    </View>
  );
}

function SignIn() {
  const { signIn } = useSession();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!email.trim() || !pw) return setErr('Geli iimaylka iyo furaha.');
    setBusy(true); setErr(null);
    const e = await signIn(email, pw);
    setBusy(false);
    if (e) { tap('warning'); setErr(e); } else tap('success');
  };
  return (
    <Screen top>
      <Hero title="Soo gal" text="Guddiga, xisaabiyaha iyo maamulaha — ansixinta, codsiyada caawimaadda iyo mutadawiciinta." />
      <Field label="Iimaylka" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="username" />
      <Field label="Furaha" value={pw} onChangeText={setPw} secureTextEntry autoComplete="password" textContentType="password" onSubmitEditing={go} returnKeyType="go" />
      {err ? <Notice tone="bad" text={err} /> : null}
      <Button title="Soo gal" icon="lock" loading={busy} onPress={go} />
      <Txt v="small" center>Akoon cusub ma jiro is-diiwaan gelin — maamulaha ayaa ku casuuma. Furaha ma ilaawday? La xiriir maamulaha.</Txt>
    </Screen>
  );
}

function Code() {
  const { verify, signOut } = useSession();
  const t = useTheme();
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async (c = code) => {
    if (c.replace(/\D/g, '').length !== 6) return setErr('Geli 6-da lambar.');
    setBusy(true); setErr(null);
    const e = await verify(c);
    setBusy(false);
    if (e) { tap('warning'); setErr(e); setCode(''); } else tap('success');
  };
  return (
    <Screen top>
      <Hero title="Xaqiijinta labaad" text="Fur barnaamijka xaqiijinta (Google Authenticator, Microsoft Authenticator…) oo geli 6-da lambar ee Fiqi Group." />
      <TextInput value={code} onChangeText={(v) => { const d = v.replace(/\D/g, '').slice(0, 6); setCode(d); setErr(null); if (d.length === 6) go(d); }}
        keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} autoFocus accessibilityLabel="Koodhka 6-da lambar"
        style={{ textAlign: 'center', fontSize: 34, letterSpacing: 12, fontWeight: '800', color: t.ink, minHeight: 72, borderRadius: Radius.lg, borderWidth: 1.5, borderColor: t.pri, backgroundColor: t.surface }} />
      {err ? <Notice tone="bad" text={err} /> : null}
      <Button title="Xaqiiji" icon="shield" loading={busy} onPress={() => go()} />
      <Button title="Ka bax" kind="ghost" onPress={signOut} />
    </Screen>
  );
}

function NotStaff() {
  const { profile, signOut } = useSession();
  return (
    <Screen top>
      <Empty icon="user" title={`Asc ${profile?.full_name || ''}`} text="Akoonkaagu wuxuu leeyahay door xubin. Tabarucyadaada iyo xubinnimadaada waxaad ka arki kartaa portalka website-ka.">
        <Button title="Fur portalka website-ka" kind="secondary" icon="ext" full={false} onPress={() => Linking.openURL(`${SITE}/maamulka.html`)} />
      </Empty>
      <Button title="Ka bax" kind="ghost" onPress={signOut} />
    </Screen>
  );
}

/* ------------------------------------------------------------------ desk */
type Pane = 'sugaya' | 'codsiyada' | 'mutadawiciinta';
function Desk() {
  const t = useTheme();
  const { profile, signOut } = useSession();
  const { data, loading, refreshing, refresh, error } = useLoad(loadDesk, [profile?.id]);
  useFocusEffect(useCallback(() => { refresh(); }, [])); // eslint-disable-line react-hooks/exhaustive-deps
  const [pane, setPane] = useState<Pane>('sugaya');
  const cases = data?.cases || [];
  const fresh = cases.filter((c) => c.status === 'cusub');
  const follow = cases.filter((c) => c.status === 'la caawiyay' && c.follow_up_on && c.follow_up_on <= today());
  const openC = cases.filter((c) => ['cusub', 'la eegayaa', 'la ansixiyay'].includes(c.status));
  const vols = data?.volunteers || [];
  const newVols = vols.filter((v) => v.status === 'cusub');
  const exp = data?.expenses || [];
  const hour = new Date().getHours();

  return (
    <Screen top refreshing={refreshing} onRefresh={refresh}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={profile?.full_name} size={46} />
        <View style={{ flex: 1 }}>
          <Txt v="small">{hour < 12 ? 'Subax wanaagsan' : hour < 17 ? 'Galab wanaagsan' : 'Fiid wanaagsan'}</Txt>
          <Txt v="h2" numberOfLines={1}>{profile?.full_name}</Txt>
        </View>
        <Tag text={ROLE_LABEL[profile!.role]} tone="gold" />
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Kpi icon="receipt" n={exp.length} l="Kharash sugaya" warn={exp.length > 0} onPress={() => setPane('sugaya')} />
        <Kpi icon="inbox" n={fresh.length} l="Codsi cusub" warn={fresh.length > 0} onPress={() => setPane('codsiyada')} />
        <Kpi icon="hand" n={newVols.length} l="Mutadawac cusub" warn={newVols.length > 0} onPress={() => setPane('mutadawiciinta')} />
      </View>

      {error ? <Notice tone="warn" text={error} /> : null}
      <Segmented<Pane> options={[['sugaya', 'Sugaya'], ['codsiyada', 'Codsiyada'], ['mutadawiciinta', 'Mutadawiciin']]} value={pane} onChange={setPane} />

      {loading ? <Skeleton h={220} r={20} /> : pane === 'sugaya' ? (
        <View style={{ gap: 10 }}>
          {exp.length ? exp.map((e, i) => (
            <Animated.View key={e.id} entering={FadeInDown.delay(i * 50)}>
              <Card onPress={() => router.push({ pathname: '/portal/kharash/[id]', params: { id: e.id } })}>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Txt v="h3">{e.title}</Txt>
                    <Txt v="small">{[data?.campaign[e.campaign_id], e.fund, data?.person[e.recorded_by || '']].filter(Boolean).join(' · ')}</Txt>
                    {!e.receipt_url ? <Txt v="small" color={t.warn}>Rasiid lama lifaaqin</Txt> : null}
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Txt v="num" style={{ fontSize: 17 }}>{money(e.amount, e.currency)}</Txt>
                    <Txt v="small">{ago(e.created_at)}</Txt>
                  </View>
                </View>
              </Card>
            </Animated.View>
          )) : <Card><Empty icon="checkCircle" title="Kharash sugaya ma jiro" text="Marka xisaabiyuhu kharash gudbiyo, halkan ayuu ka muuqanayaa si xubin kale u ansixiso." /></Card>}
          {follow.length ? (
            <View style={{ gap: 10, marginTop: 8 }}>
              <Txt v="eyebrow">Dib u eegid maanta · {follow.length}</Txt>
              {follow.map((c) => <CaseRow key={c.id} c={c} />)}
            </View>
          ) : null}
        </View>
      ) : pane === 'codsiyada' ? (
        <View style={{ gap: 10 }}>
          {openC.length ? openC.sort((a, b) => (b.urgency === 'degdeg' ? 1 : 0) - (a.urgency === 'degdeg' ? 1 : 0) || a.created_at.localeCompare(b.created_at))
            .map((c, i) => <Animated.View key={c.id} entering={FadeInDown.delay(Math.min(i, 8) * 40)}><CaseRow c={c} /></Animated.View>)
            : <Card><Empty icon="inbox" title="Codsi furan ma jiro" text="Codsiyada bogga “Codso caawimaad” halkan ayay ka muuqdaan." /></Card>}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {vols.length ? vols.slice(0, 60).map((v) => (
            <Card key={v.id}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <Avatar name={v.full_name} />
                <View style={{ flex: 1 }}>
                  <Txt v="h3">{v.full_name}</Txt>
                  <Txt v="small" numberOfLines={1}>{[v.skills.join(', '), v.area].filter(Boolean).join(' · ')}</Txt>
                </View>
                <Tag text={v.status === 'cusub' ? 'Cusub' : v.status === 'firfircoon' ? 'Firfircoon' : v.status === 'joogsaday' ? 'Joogsaday' : 'La la xiriiray'}
                  tone={v.status === 'cusub' ? 'info' : v.status === 'firfircoon' ? 'ok' : 'mute'} />
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <Button title="Wac" icon="phone" small style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:+${intlPhone(v.phone)}`)} />
                <Button title="WhatsApp" icon="wa" small kind="secondary" style={{ flex: 1 }} onPress={() => Linking.openURL(`https://wa.me/${intlPhone(v.phone)}`)} />
              </View>
            </Card>
          )) : <Card><Empty icon="hand" title="Weli mutadawac ma jiro" text="Dadka isu diiwaan geliya halkan ayay ka muuqdaan." /></Card>}
        </View>
      )}

      <Pressable onPress={() => Linking.openURL(`${SITE}/maamulka.html`)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10 }}>
        <Icon name="ext" size={16} color={t.pri} />
        <Text style={{ color: t.pri, fontWeight: '700' }}>Portalka buuxa (warbixinno, xisaabaad, dejin)</Text>
      </Pressable>
      <Button title="Ka bax" kind="ghost" icon="logout" onPress={signOut} />
    </Screen>
  );
}

function Kpi({ icon, n, l, warn, onPress }: { icon: IconName; n: number; l: string; warn?: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} style={({ pressed }) => ({ flex: 1, padding: 14, gap: 8, borderRadius: Radius.lg, borderWidth: 1,
      borderColor: warn ? t.gold : t.line, backgroundColor: warn ? t.goldSoft : t.surface, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <Icon name={icon} size={19} color={warn ? t.gold : t.muted} />
      <Text style={{ fontSize: 26, fontWeight: '800', color: t.ink, fontVariant: ['tabular-nums'] }}>{n}</Text>
      <Text style={{ fontSize: 12, color: t.ink2, fontWeight: '600' }}>{l}</Text>
    </Pressable>
  );
}

function CaseRow({ c }: { c: import('@/lib/staff').Case }) {
  const t = useTheme();
  const [lbl, tone] = CASE_STATUS[c.status] || [c.status, 'mute'];
  return (
    <Card onPress={() => router.push({ pathname: '/portal/codsi/[id]', params: { id: c.id } })}
      style={c.urgency === 'degdeg' ? { borderLeftWidth: 4, borderLeftColor: t.bad } : undefined}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <Txt v="eyebrow">{c.category}</Txt>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {c.urgency === 'degdeg' ? <Tag text="Degdeg" tone="bad" /> : null}
          <Tag text={lbl} tone={tone} />
        </View>
      </View>
      <Txt v="h3">{needName(c)}</Txt>
      <Txt v="small">{[c.for_someone_else ? `codsade: ${c.full_name}` : null, [c.village, c.district].filter(Boolean).join(', ') || null, c.ref_code,
        c.status === 'la caawiyay' && c.follow_up_on ? `dib u eegid ${soDate(c.follow_up_on)}` : ago(c.created_at)].filter(Boolean).join(' · ')}</Txt>
    </Card>
  );
}
