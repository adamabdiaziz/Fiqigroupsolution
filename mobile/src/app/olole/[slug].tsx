/**
 * One campaign — the GoFundMe-style page, in Fiqi Group's accountable form:
 * what came in, what went out and who approved it, what each gift does,
 * progress news, and a way to follow by email.
 */
import { BlurView } from 'expo-blur';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, RefreshControl, Share, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Cover, GiftRow } from '@/components/campaign';
import { MaxWidth, Radius, Space } from '@/constants/theme';
import { getCampaign, getOrg, publicFile, useLoad } from '@/lib/api';
import { SITE } from '@/lib/config';
import { isEmail, money, moneyShort, soDate } from '@/lib/format';
import { saved } from '@/lib/prefs';
import { friendly, supabase } from '@/lib/supabase';
import { Icon } from '@/ui/icon';
import { Button, Card, Empty, KV, Notice, Progress, Segmented, Skeleton, Tag, tap, Txt, useTheme } from '@/ui/kit';
import { useToast } from '@/ui/toast';

type TabKey = 'story' | 'news' | 'gifts' | 'spend' | 'words';
const COVER = 320;

export default function CampaignScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const t = useTheme();
  const ins = useSafeAreaInsets();
  const toast = useToast();
  const { data, loading, refreshing, refresh, error } = useLoad(async () => {
    const [d, org] = await Promise.all([getCampaign(String(slug)), getOrg()]);
    return d ? { ...d, org } : null;
  }, [slug]);
  const [tab, setTab] = useState<TabKey>('story');
  const [isSaved, setIsSaved] = useState(() => saved.has(String(slug)));
  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => { y.value = e.contentOffset.y; });
  const coverStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(y.value, [-200, 0, COVER], [-100, 0, COVER * 0.45]) }, { scale: interpolate(y.value, [-200, 0], [1.6, 1], 'clamp') }],
  }));

  if (loading) {
    return <View style={{ flex: 1, backgroundColor: t.bg, padding: Space.xl, paddingTop: ins.top + 80, gap: 16 }}><Skeleton h={220} r={22} /><Skeleton h={28} w="70%" /><Skeleton h={120} r={20} /></View>;
  }
  if (!data) {
    return <View style={{ flex: 1, backgroundColor: t.bg, padding: Space.xl, paddingTop: ins.top + 90 }}><Empty icon="flag" title={error || 'Ololahan lama helin'} text="Waxaa laga yaabaa in la xiray ama aan weli la daabicin.">
      <Button title="Dib u noqo" kind="secondary" full={false} onPress={() => router.back()} /></Empty></View>;
  }

  const { campaign: c, gifts, spends, updates, support, org } = data;
  const goal = Number(c.goal_amount || 0);
  const raised = Number(c.total_raised || 0);
  const spent = Number(c.total_spent || 0);
  const pct = goal ? Math.min(100, (raised / goal) * 100) : 0;
  const closed = c.status !== 'furan';
  const url = `${SITE}/o/${c.slug}`;
  const impact = (c.impact || []).filter((x) => Number(x.amount) > 0 && x.label);
  const give = (amount?: number) => router.push({ pathname: '/bixi/[slug]', params: { slug: c.slug, ...(amount ? { lacag: String(amount) } : {}) } });
  const share = async () => {
    tap();
    try { await Share.share({ message: `${c.title} — ${moneyShort(raised, c.currency)} ayaa la ururiyay. Ka qayb qaado: ${url}`, url }); } catch { /* cancelled */ }
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, height: COVER + 40 }, coverStyle]}>
        <Cover c={c} />
        <LinearGradient colors={['rgba(8,20,15,0.45)', 'transparent', 'rgba(8,20,15,0.35)']} style={{ position: 'absolute', inset: 0 }} />
      </Animated.View>

      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#fff" progressViewOffset={ins.top + 40} />}
        contentContainerStyle={{ paddingTop: COVER - 28, paddingBottom: ins.bottom + 120 }}>
        <View style={{ backgroundColor: t.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: Space.xxl }}>
          <View style={{ width: '100%', maxWidth: MaxWidth, alignSelf: 'center', paddingHorizontal: Space.xl, gap: Space.xl }}>
            <Animated.View entering={FadeInDown.duration(450)} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Tag text={c.category} tone="info" />
                {closed ? <Tag text="La xiray" tone="mute" /> : <Tag text="Furan" tone="ok" />}
              </View>
              <Txt v="h1">{c.title}</Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
                {c.location ? <Meta icon="pin" text={c.location} /> : null}
                {c.organiser ? <Meta icon="user" text={c.organiser} /> : null}
                {c.starts_on ? <Meta icon="calendar" text={`Laga bilaabay ${soDate(c.starts_on)}`} /> : null}
              </View>
            </Animated.View>

            {/* money */}
            <Card elevated>
              <Txt v="numBig">{moneyShort(raised, c.currency)}</Txt>
              <Txt v="small" style={{ marginTop: 2 }}>{goal ? `laga ururiyay yoolka ${moneyShort(goal, c.currency)}` : 'la ururiyay'}</Txt>
              {goal ? (
                <View style={{ marginTop: 14, gap: 8 }}>
                  <View>
                    <Progress pct={pct} height={10} />
                    {[25, 50, 75].map((m) => (
                      <View key={m} style={{ position: 'absolute', left: `${m}%`, top: 0, bottom: 0, width: 2, backgroundColor: t.surface }} />
                    ))}
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Txt v="small">{Math.round(pct)}% la gaaray</Txt>
                    <Txt v="small">{money(Math.max(0, goal - raised), c.currency)} ka maqan</Txt>
                  </View>
                  {pct >= 25 && !closed ? (
                    <Text style={{ color: t.pri, fontWeight: '700', fontSize: 13.5 }}>
                      {pct >= 100 ? 'Yoolka waa la gaaray — mahadsanid!' : pct >= 75 ? 'Wax yar ayaa hadhay' : pct >= 50 ? 'Kala badh ayaa la gaaray' : 'Rubuc ayaa la gaaray — bilow wanaagsan'}
                    </Text>
                  ) : null}
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', marginTop: 16, borderWidth: 1, borderColor: t.line, borderRadius: Radius.md, overflow: 'hidden' }}>
                <Fact n={String(c.contributor_count || 0)} l="Tabaruc" />
                <Fact n={moneyShort(spent, c.currency)} l="La bixiyay" border />
                <Fact n={c.days_left != null ? String(c.days_left) : closed ? '0' : '∞'} l={c.days_left != null ? 'Maalmo hadhay' : closed ? 'La xiray' : 'Muddo furan'} border />
              </View>
              {gifts.slice(0, 3).length ? (
                <View style={{ marginTop: 14, borderTopWidth: 1, borderTopColor: t.line, paddingTop: 6 }}>
                  {gifts.slice(0, 3).map((g) => <GiftRow key={g.id} g={g} />)}
                </View>
              ) : null}
            </Card>

            {/* what a gift does */}
            {impact.length && !closed ? (
              <View style={{ gap: 10 }}>
                <Txt v="eyebrow">Waxa tabarucaagu qabto</Txt>
                {impact.map((x, i) => (
                  <Animated.View key={x.amount} entering={FadeInDown.delay(i * 60)}>
                    <Pressable onPress={() => { tap(); give(Number(x.amount)); }} accessibilityRole="button"
                      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: Radius.md,
                        borderWidth: 1, borderColor: pressed ? t.pri : t.line, backgroundColor: pressed ? t.priSoft : t.surface })}>
                      <Text style={{ width: 64, fontSize: 17, fontWeight: '800', color: t.pri }}>{moneyShort(x.amount, c.currency)}</Text>
                      <Text style={{ flex: 1, fontSize: 14.5, lineHeight: 20, color: t.ink2 }}>{x.label}</Text>
                      <Icon name="chevron" size={16} color={t.muted} />
                    </Pressable>
                  </Animated.View>
                ))}
              </View>
            ) : null}

            {closed ? <Notice tone="info" text={`Ololahan waa la xiray. ${c.closed_note || 'Mahadsanid cid kasta oo ka qayb qaadatay.'}`} /> : null}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Wadaag" kind="secondary" icon="share" style={{ flex: 1 }} onPress={share} />
              <Button title="Koobi xiriirka" kind="secondary" icon="link" style={{ flex: 1 }} onPress={async () => { await Clipboard.setStringAsync(url); toast('Xiriirka waa la koobiyeeyay'); }} />
            </View>

            <Follow slug={c.slug} onDone={(m) => toast(m)} />

            {/* tabs */}
            <Segmented<TabKey> value={tab} onChange={setTab} options={[
              ['story', 'Sheekada'], ['news', `War ${updates.length || ''}`.trim()], ['gifts', `Bixiye ${gifts.length || ''}`.trim()], ['spend', 'Kharash'],
            ]} />
            {tab === 'story' ? (
              <View style={{ gap: 12 }}>
                {(c.description || c.summary || 'Faahfaahin dheeraad ah weli lama qorin.').split(/\n{2,}/).map((p, i) => <Txt key={i}>{p.trim()}</Txt>)}
                {support.length ? (
                  <View style={{ gap: 10, marginTop: 8 }}>
                    <Txt v="eyebrow">Erayada taageerada</Txt>
                    {support.slice(0, 8).map((s) => (
                      <Card key={s.id} pad={14}>
                        <Txt v="body" style={{ fontStyle: 'italic' }}>“{s.message}”</Txt>
                        <Txt v="small" style={{ marginTop: 6 }}>— {s.name}</Txt>
                      </Card>
                    ))}
                  </View>
                ) : null}
              </View>
            ) : tab === 'news' ? (
              updates.length ? updates.map((u) => (
                <Card key={u.id}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                    {u.kind === 'dhammays' ? <Tag text="Caddayn: la dhammeeyay" tone="ok" /> : <Tag text="War" tone="info" />}
                    <Txt v="small">{soDate(u.happened_on || u.created_at)}</Txt>
                  </View>
                  <Txt v="h3">{u.title}</Txt>
                  {u.body ? <Txt style={{ marginTop: 6 }}>{u.body}</Txt> : null}
                  {u.photos?.length ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                      {u.photos.slice(0, 4).map((p) => <Image key={p} source={{ uri: publicFile(p)! }} style={{ width: '48%', aspectRatio: 4 / 3, borderRadius: 12 }} contentFit="cover" />)}
                    </View>
                  ) : null}
                  <Txt v="small" style={{ marginTop: 8 }}>{[u.author_name ? `Waxaa qoray ${u.author_name}` : null, u.confirmed_by_name ? `waxaa xaqiijiyay ${u.confirmed_by_name}` : null].filter(Boolean).join(' · ')}</Txt>
                </Card>
              )) : <Empty icon="report" title="Weli war lama daabicin" text="Raac ololaha si aad email u hesho marka war la daabaco." />
            ) : tab === 'gifts' ? (
              gifts.length ? <Card pad={14}>{gifts.map((g, i) => <View key={g.id} style={i ? { borderTopWidth: 1, borderTopColor: t.line } : null}><GiftRow g={g} sub={g.fund !== 'Guud' ? g.fund : undefined} /></View>)}</Card>
                : <Empty icon="heart" title="Noqo kii ugu horreeyay" text="Weli tabaruc lama diiwaan gelin." />
            ) : (
              spends.length ? spends.map((s) => (
                <Card key={s.id} pad={14}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                    <Txt v="h3" style={{ flex: 1 }}>{s.title}</Txt>
                    <Txt v="num">{money(s.amount, s.currency)}</Txt>
                  </View>
                  <Txt v="small" style={{ marginTop: 4 }}>{[soDate(s.spent_on), s.payee, s.fund === 'Zakada' ? `Zakat: ${s.zakat_category}` : null].filter(Boolean).join(' · ')}</Txt>
                  {s.description ? <Txt style={{ marginTop: 6 }}>{s.description}</Txt> : null}
                  {s.approved_by_name ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                      <Icon name="shield" size={15} color={t.ok} />
                      <Text style={{ color: t.ok, fontSize: 13, fontWeight: '700' }}>Ansixiyay {s.approved_by_name}</Text>
                    </View>
                  ) : null}
                </Card>
              )) : <Empty icon="receipt" title="Weli kharash lama ansixin" text="Kharash kasta waxaa ansixiya xubin guddi oo aan ahayn qofka diiwaan geliyay." />
            )}

            {org?.org_name ? <KV k="Ururka" v={`${org.org_name}${org.phone ? ' · ' + org.phone : ''}`} /> : null}
            <Txt v="small" center>Kharash kasta waxaa ansixiya xubin guddi oo aan ahayn qofka diiwaan geliyay.</Txt>
          </View>
        </View>
      </Animated.ScrollView>

      {/* top bar */}
      <View style={{ position: 'absolute', top: ins.top + 6, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' }}>
        <RoundBtn icon="back" label="Dib u noqo" onPress={() => router.back()} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <RoundBtn icon="bookmark" label={isSaved ? 'Ka saar kaydka' : 'Keydi'} active={isSaved} onPress={() => { const on = saved.toggle(c.slug, c.title); setIsSaved(on); toast(on ? 'Waa la keydiyay — ka eeg “Aniga”' : 'Kaydka waa laga saaray'); }} />
          <RoundBtn icon="share" label="Wadaag" onPress={share} />
        </View>
      </View>

      {/* sticky give bar */}
      {!closed ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: ins.bottom + 10, paddingTop: 12, paddingHorizontal: Space.xl,
          borderTopWidth: 1, borderTopColor: t.line, overflow: 'hidden', backgroundColor: Platform.OS === 'ios' ? 'transparent' : t.surface }}>
          {Platform.OS === 'ios' ? <BlurView tint={t.dark ? 'dark' : 'light'} intensity={90} style={{ position: 'absolute', inset: 0 }} /> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, maxWidth: MaxWidth, width: '100%', alignSelf: 'center' }}>
            <View style={{ flex: 1 }}>
              <Txt v="num" style={{ fontSize: 17 }}>{moneyShort(raised, c.currency)}</Txt>
              <Txt v="small">{goal ? `${Math.round(pct)}% ee yoolka` : `${c.contributor_count} tabaruc`}</Txt>
            </View>
            <Button title={org?.online_payments_enabled ? 'Bixi hadda' : 'Deeq bixi'} icon="heart" full={false} haptic="medium" onPress={() => give()} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function Meta({ icon, text }: { icon: 'pin' | 'user' | 'calendar'; text: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Icon name={icon} size={15} color={t.muted} />
      <Text style={{ color: t.muted, fontSize: 13.5 }}>{text}</Text>
    </View>
  );
}

function Fact({ n, l, border }: { n: string; l: string; border?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, paddingVertical: 12, alignItems: 'center', borderLeftWidth: border ? 1 : 0, borderLeftColor: t.line, backgroundColor: t.surface2 }}>
      <Text style={{ fontSize: 17, fontWeight: '800', color: t.ink, fontVariant: ['tabular-nums'] }}>{n}</Text>
      <Text style={{ fontSize: 11.5, color: t.muted, marginTop: 2 }}>{l}</Text>
    </View>
  );
}

function RoundBtn({ icon, label, onPress, active }: { icon: 'back' | 'share' | 'bookmark'; label: string; onPress: () => void; active?: boolean }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={label} hitSlop={8}
      style={{ width: 42, height: 42, borderRadius: 21, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(10,22,18,0.35)' }}>
      {Platform.OS === 'ios' ? <BlurView tint="dark" intensity={40} style={{ position: 'absolute', inset: 0 }} /> : null}
      <Icon name={icon} size={20} color={active ? '#FFC14D' : '#fff'} width={active ? 2.6 : 2} />
    </Pressable>
  );
}

function Follow({ slug, onDone }: { slug: string; onDone: (m: string) => void }) {
  const t = useTheme();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const submit = async () => {
    if (!isEmail(email)) { setMsg('Geli iimayl sax ah.'); return; }
    setBusy(true);
    const { data, error } = await supabase.rpc('follow', { p_email: email.trim(), p_campaign_slug: slug });
    setBusy(false);
    if (error) { setMsg(friendly(error, 'Lama diri karin. Isku day mar kale.')); return; }
    setDone(true);
    const m = data === 'horay' ? 'Horeba waad raacaysay ololahan.' : `Email xaqiijin ah ayaa loo diray ${email.trim()}.`;
    setMsg(m); onDone(m);
  };
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: t.priSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="bell" size={20} color={t.pri} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt v="h3">La soco ololahan</Txt>
          <Txt v="small">Email marka ceel la qodo, cunto la qaybiyo ama lacag la isticmaalo. Ma jiro spam.</Txt>
        </View>
      </View>
      {!done ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput value={email} onChangeText={(v) => { setEmail(v); setMsg(null); }} placeholder="Iimaylkaaga" placeholderTextColor={t.muted}
            keyboardType="email-address" autoCapitalize="none" autoComplete="email" accessibilityLabel="Iimaylkaaga"
            style={{ flex: 1, minHeight: 48, borderRadius: Radius.md, borderWidth: 1, borderColor: t.line2, paddingHorizontal: 14, fontSize: 16, color: t.ink, backgroundColor: t.surface }} />
          <Button title="La soco" full={false} small loading={busy} onPress={submit} style={{ justifyContent: 'center' }} />
        </View>
      ) : null}
      {msg ? <Txt v="small" color={done ? t.pri : t.bad}>{msg}</Txt> : null}
    </Card>
  );
}
