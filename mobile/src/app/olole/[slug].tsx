/**
 * One campaign, bright and tactile: the cover photo full width with round
 * white buttons, then a sheet with the title, a money card (big figure,
 * thick progress bar, three coloured facts), what each gift does as
 * pressable amounts, the story / news / gifts / spending, and following by
 * email. The green "give" button stays at the bottom.
 */
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, Share, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { catIcon, Cover, GiftRow } from '@/components/campaign';
import { catColor, Fonts, MaxWidth, Radius, Space } from '@/constants/theme';
import { getCampaign, getOrg, publicFile, useLoad } from '@/lib/api';
import { SITE } from '@/lib/config';
import { isEmail, money, moneyShort, soDate } from '@/lib/format';
import { saved } from '@/lib/prefs';
import { friendly, supabase } from '@/lib/supabase';
import { Icon, type IconName } from '@/ui/icon';
import { Button, Card, Empty, KV, Notice, Progress, Segmented, Skeleton, Tactile, Tag, Txt, useTheme } from '@/ui/kit';
import { useToast } from '@/ui/toast';

type TabKey = 'story' | 'news' | 'gifts' | 'spend';
const COVER = 300;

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
  const back = () => (router.canGoBack() ? router.back() : router.replace('/ololeyaasha'));

  if (loading) {
    return <View style={{ flex: 1, backgroundColor: t.bg, padding: Space.xl, paddingTop: ins.top + 60, gap: 16 }}><Skeleton h={220} r={Radius.xl} /><Skeleton h={30} w="75%" /><Skeleton h={170} r={Radius.lg} /></View>;
  }
  if (!data) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, padding: Space.xl, paddingTop: ins.top + 60 }}>
        <Empty icon="flag" title={error || 'Ololahan lama helin'} text="Waxaa laga yaabaa in la xiray ama aan weli la daabicin.">
          <Button title="Dib u noqo" kind="secondary" full={false} onPress={back} />
        </Empty>
      </View>
    );
  }

  const { campaign: c, gifts, spends, updates, support, org } = data;
  const cc = catColor(c.category);
  const goal = Number(c.goal_amount || 0);
  const raised = Number(c.total_raised || 0);
  const spent = Number(c.total_spent || 0);
  const pct = goal ? Math.min(100, (raised / goal) * 100) : 0;
  const closed = c.status !== 'furan';
  const url = `${SITE}/o/${c.slug}`;
  const impact = (c.impact || []).filter((x) => Number(x.amount) > 0 && x.label);
  const give = (amount?: number) => router.push({ pathname: '/bixi/[slug]', params: { slug: c.slug, ...(amount ? { lacag: String(amount) } : {}) } });
  const share = async () => {
    try { await Share.share({ message: `${c.title} — ${moneyShort(raised, c.currency)} ayaa la ururiyay. Ka qayb qaado: ${url}`, url }); } catch { /* cancelled */ }
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView style={{ flex: 1 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.pri} progressViewOffset={ins.top + 40} />}
        contentContainerStyle={{ paddingBottom: ins.bottom + (closed ? 40 : 120) }}>
        <View style={{ height: COVER + ins.top, backgroundColor: cc.soft }}><Cover c={c} iconSize={64} /></View>

        <View style={{ marginTop: -28, backgroundColor: t.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: Space.xl }}>
          <View style={{ width: '100%', maxWidth: MaxWidth, alignSelf: 'center', paddingHorizontal: Space.xl, gap: Space.xl }}>
            {/* title */}
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill, backgroundColor: cc.soft }}>
                  <Icon name={catIcon(c.category)} size={14} color={cc.edge} width={2.4} />
                  <Text style={{ fontFamily: Fonts.heavy, fontSize: 13, color: cc.edge }}>{c.category}</Text>
                </View>
                {closed ? <Tag text="La xiray" tone="mute" /> : <Tag text="Furan" tone="ok" />}
              </View>
              <Txt v="h1">{c.title}</Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
                {c.location ? <Meta icon="pin" text={c.location} /> : null}
                {c.organiser ? <Meta icon="user" text={c.organiser} /> : null}
                {c.starts_on ? <Meta icon="calendar" text={soDate(c.starts_on)} /> : null}
              </View>
            </View>

            {/* money */}
            <Card>
              <Txt v="numBig">{moneyShort(raised, c.currency)}</Txt>
              <Txt v="small" style={{ fontFamily: Fonts.bold }}>{goal ? `laga ururiyay yoolka ${money(goal, c.currency)}` : 'la ururiyay'}</Txt>
              {goal ? (
                <View style={{ marginTop: 14, gap: 8 }}>
                  <Progress pct={pct} height={16} />
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontFamily: Fonts.heavy, fontSize: 14, color: t.pri2 }}>{Math.round(pct)}% la gaaray</Text>
                    <Text style={{ fontFamily: Fonts.bold, fontSize: 13.5, color: t.muted }}>{pct >= 100 ? 'Yoolka waa la gaaray' : `${money(Math.max(0, goal - raised), c.currency)} ka maqan`}</Text>
                  </View>
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
                <Fact n={String(c.contributor_count || 0)} l="tabaruc" bg={t.surface2} fg={t.pri2} />
                <Fact n={moneyShort(spent, c.currency)} l="la bixiyay" bg={t.surface2} fg={t.muted} />
                <Fact n={c.days_left != null ? String(c.days_left) : closed ? '0' : '∞'} l={c.days_left != null ? 'maalmood' : 'muddo'} bg={t.surface2} fg={t.muted} />
              </View>
              {gifts.length ? <View style={{ marginTop: 10 }}>{gifts.slice(0, 3).map((g, i) => <GiftRow key={g.id} g={g} first={i === 0} />)}</View> : null}
            </Card>

            {/* what a gift does */}
            {impact.length && !closed ? (
              <View style={{ gap: 10 }}>
                <Txt v="h2">Waxa tabarucaagu qabto</Txt>
                {impact.map((x) => (
                  <Tactile key={x.amount} onPress={() => give(Number(x.amount))} color={t.surface} edge={t.line} border={t.line} radius={Radius.lg} label={`${moneyShort(x.amount, c.currency)}: ${x.label}`}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12 }}>
                      <View style={{ minWidth: 70, paddingHorizontal: 10, paddingVertical: 9, borderRadius: 12, backgroundColor: t.priTint, alignItems: 'center' }}>
                        <Text style={{ fontFamily: Fonts.black, fontSize: 17, color: t.pri2 }}>{moneyShort(x.amount, c.currency)}</Text>
                      </View>
                      <Text style={{ flex: 1, fontFamily: Fonts.bold, fontSize: 15, lineHeight: 21, color: t.ink }}>{x.label}</Text>
                      <Icon name="chevron" size={17} color={t.line2} width={2.4} />
                    </View>
                  </Tactile>
                ))}
              </View>
            ) : null}

            {closed ? <Notice text={`Ololahan waa la xiray. ${c.closed_note || 'Mahadsanid cid kasta oo ka qayb qaadatay.'}`} /> : null}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Wadaag" kind="secondary" icon="share" style={{ flex: 1 }} full={false} onPress={share} />
              <Button title="Koobi" kind="secondary" icon="link" style={{ flex: 1 }} full={false} onPress={async () => { await Clipboard.setStringAsync(url); toast('Xiriirka waa la koobiyeeyay'); }} />
            </View>

            {/* the record */}
            <Segmented<TabKey> value={tab} onChange={setTab} options={[
              ['story', 'Sheekada'], ['news', `War${updates.length ? ` ${updates.length}` : ''}`], ['gifts', `Bixiye${gifts.length ? ` ${gifts.length}` : ''}`], ['spend', 'Kharash'],
            ]} />
            {tab === 'story' ? (
              <View style={{ gap: 12 }}>
                {(c.description || c.summary || 'Faahfaahin dheeraad ah weli lama qorin.').split(/\n{2,}/).map((p, i) => <Txt key={i}>{p.trim()}</Txt>)}
                {support.length ? (
                  <View style={{ gap: 10, marginTop: 6 }}>
                    <Txt v="h3">Erayada taageerada</Txt>
                    {support.slice(0, 8).map((s) => (
                      <View key={s.id} style={{ padding: 14, borderRadius: Radius.lg, backgroundColor: t.surface2, gap: 6 }}>
                        <Txt v="quote">“{s.message}”</Txt>
                        <Text style={{ fontFamily: Fonts.heavy, fontSize: 13, color: t.muted }}>{s.name}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            ) : tab === 'news' ? (
              updates.length ? updates.map((u) => (
                <Card key={u.id}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                    {u.kind === 'dhammays' ? <Tag text="Caddayn: la dhammeeyay" tone="ok" /> : <Tag text="War" tone="info" />}
                    <Txt v="small">{soDate(u.happened_on || u.created_at)}</Txt>
                  </View>
                  <Txt v="h3">{u.title}</Txt>
                  {u.body ? <Txt style={{ marginTop: 6 }}>{u.body}</Txt> : null}
                  {u.photos?.length ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                      {u.photos.slice(0, 4).map((p) => <Image key={p} source={{ uri: publicFile(p)! }} style={{ width: '48%', aspectRatio: 4 / 3, borderRadius: 14 }} contentFit="cover" />)}
                    </View>
                  ) : null}
                  <Txt v="small" style={{ marginTop: 8 }}>{[u.author_name ? `Waxaa qoray ${u.author_name}` : null, u.confirmed_by_name ? `waxaa xaqiijiyay ${u.confirmed_by_name}` : null].filter(Boolean).join(' · ')}</Txt>
                </Card>
              )) : <Empty icon="report" title="Weli war lama daabicin" text="Raac ololaha si aad email u hesho marka war la daabaco." />
            ) : tab === 'gifts' ? (
              gifts.length ? <Card pad={14}>{gifts.map((g, i) => <GiftRow key={g.id} g={g} first={i === 0} sub={g.fund !== 'Guud' ? g.fund : undefined} />)}</Card>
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
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: t.priSoft }}>
                      <Icon name="shield" size={14} color={t.pri2} width={2.2} />
                      <Text style={{ color: t.pri2, fontSize: 13, fontFamily: Fonts.heavy }}>Ansixiyay {s.approved_by_name}</Text>
                    </View>
                  ) : null}
                </Card>
              )) : <Empty icon="receipt" title="Weli kharash lama ansixin" text="Kharash kasta waxaa ansixiya xubin guddi oo aan ahayn qofka diiwaan geliyay." />
            )}

            <Follow slug={c.slug} onDone={(m) => toast(m)} />

            {org?.org_name ? <KV k="Ururka" v={`${org.org_name}${org.phone ? ' · ' + org.phone : ''}`} /> : null}
            <Txt v="small" center>Kharash kasta waxaa ansixiya xubin guddi oo aan ahayn qofka diiwaan geliyay.</Txt>
          </View>
        </View>
      </ScrollView>

      {/* round white buttons over the photo */}
      <View pointerEvents="box-none" style={{ position: 'absolute', top: ins.top + 8, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' }}>
        <RoundBtn icon="back" label="Dib u noqo" onPress={back} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <RoundBtn icon="bookmark" label={isSaved ? 'Ka saar kaydka' : 'Keydi'} active={isSaved}
            onPress={() => { const on = saved.toggle(c.slug, c.title); setIsSaved(on); toast(on ? 'Waa la keydiyay — ka eeg “Aniga”' : 'Kaydka waa laga saaray'); }} />
          <RoundBtn icon="share" label="Wadaag" onPress={share} />
        </View>
      </View>

      {/* sticky give bar */}
      {!closed ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: Math.max(ins.bottom, 10) + 4, paddingTop: 12, paddingHorizontal: Space.xl,
          borderTopWidth: 2, borderTopColor: t.line, backgroundColor: t.bg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, maxWidth: MaxWidth, width: '100%', alignSelf: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: Fonts.black, fontSize: 18, color: t.ink, fontVariant: ['tabular-nums'] }}>{moneyShort(raised, c.currency)}</Text>
              <Txt v="small" style={{ fontFamily: Fonts.bold }}>{goal ? `${Math.round(pct)}% ee yoolka` : `${c.contributor_count} tabaruc`}</Txt>
            </View>
            <Button title={org?.online_payments_enabled ? 'Bixi hadda' : 'Deeq bixi'} icon="heart" full={false} haptic="medium" onPress={() => give()} style={{ minWidth: 160 }} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function Meta({ icon, text }: { icon: IconName; text: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Icon name={icon} size={15} color={t.muted} width={2.2} />
      <Text style={{ color: t.muted, fontSize: 13.5, fontFamily: Fonts.bold }}>{text}</Text>
    </View>
  );
}

function Fact({ n, l, bg, fg }: { n: string; l: string; bg: string; fg: string }) {
  return (
    <View style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 14, backgroundColor: bg }}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: Fonts.black, fontSize: 18, color: '#10231A', fontVariant: ['tabular-nums'] }}>{n}</Text>
      <Text style={{ fontFamily: Fonts.heavy, fontSize: 12, color: fg }}>{l}</Text>
    </View>
  );
}

function RoundBtn({ icon, label, onPress, active }: { icon: IconName; label: string; onPress: () => void; active?: boolean }) {
  const t = useTheme();
  return (
    <Tactile onPress={onPress} color="#FFFFFF" edge="#D3DED7" radius={22} label={label} depth={3}>
      <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={21} color={active ? t.pri : t.ink} width={active ? 2.8 : 2.2} />
      </View>
    </Tactile>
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
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: t.priTint, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="bell" size={22} color={t.pri2} width={2} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt v="h3">La soco ololahan</Txt>
          <Txt v="small">Email marka ceel la qodo ama lacag la isticmaalo. Ma jiro spam.</Txt>
        </View>
      </View>
      {!done ? (
        <View style={{ gap: 10 }}>
          <TextInput value={email} onChangeText={(v) => { setEmail(v); setMsg(null); }} placeholder="Iimaylkaaga" placeholderTextColor={t.muted}
            keyboardType="email-address" autoCapitalize="none" autoComplete="email" accessibilityLabel="Iimaylkaaga"
            style={{ minHeight: 50, borderRadius: Radius.md, borderWidth: 2, borderColor: t.line, paddingHorizontal: 14, fontSize: 16, color: t.ink, backgroundColor: t.surface2 }} />
          <Button title="La soco" kind="secondary" icon="bell" small loading={busy} onPress={submit} />
        </View>
      ) : null}
      {msg ? <Txt v="small" color={done ? t.pri2 : t.bad}>{msg}</Txt> : null}
    </Card>
  );
}
