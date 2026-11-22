/**
 * One campaign, set as a long-read with the ledger built in: headline and
 * byline, the photograph with its caption, the money as plain figures, what
 * each gift does, then the story, news, every gift and every approved
 * expense. One button — give — lives in the bar at the bottom.
 */
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Share, Text, TextInput, View } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Cover, GiftRow } from '@/components/campaign';
import { Fonts, MaxWidth, Radius, Space } from '@/constants/theme';
import { getCampaign, getOrg, publicFile, useLoad } from '@/lib/api';
import { SITE } from '@/lib/config';
import { isEmail, money, moneyShort, soDate } from '@/lib/format';
import { saved } from '@/lib/prefs';
import { friendly, supabase } from '@/lib/supabase';
import { Icon, type IconName } from '@/ui/icon';
import { Button, Empty, hair, KV, Notice, Progress, Segmented, Skeleton, tap, Txt, useTheme } from '@/ui/kit';
import { useToast } from '@/ui/toast';

type TabKey = 'story' | 'news' | 'gifts' | 'spend';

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

  const bar = (actions?: React.ReactNode) => (
    <View style={{ paddingTop: ins.top + 4, paddingHorizontal: 12, paddingBottom: 6, backgroundColor: t.bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <IconBtn icon="back" label="Dib u noqo" onPress={() => (router.canGoBack() ? router.back() : router.replace('/ololeyaasha'))} />
      <View style={{ flexDirection: 'row', gap: 4 }}>{actions}</View>
    </View>
  );

  if (loading) {
    return <View style={{ flex: 1, backgroundColor: t.bg }}>{bar()}<View style={{ padding: Space.xl, gap: 14 }}><Skeleton h={14} w="40%" /><Skeleton h={34} w="85%" /><Skeleton h={230} /><Skeleton h={60} /></View></View>;
  }
  if (!data) {
    return <View style={{ flex: 1, backgroundColor: t.bg }}>{bar()}<View style={{ padding: Space.xl }}><Empty icon="flag" title={error || 'Ololahan lama helin'} text="Waxaa laga yaabaa in la xiray ama aan weli la daabicin.">
      <Button title="Dib u noqo" kind="secondary" full={false} onPress={() => router.back()} /></Empty></View></View>;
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
  const byline = [c.organiser, c.starts_on ? `laga bilaabay ${soDate(c.starts_on)}` : null].filter(Boolean).join(' · ');

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      {bar(<>
        <IconBtn icon="bookmark" label={isSaved ? 'Ka saar kaydka' : 'Keydi'} active={isSaved}
          onPress={() => { const on = saved.toggle(c.slug, c.title); setIsSaved(on); toast(on ? 'Waa la keydiyay — ka eeg “Aniga”' : 'Kaydka waa laga saaray'); }} />
        <IconBtn icon="share" label="Wadaag" onPress={share} />
      </>)}

      <ScrollView style={{ flex: 1 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.muted} />}
        contentContainerStyle={{ paddingBottom: ins.bottom + (closed ? 40 : 120) }}>
        <View style={{ width: '100%', maxWidth: MaxWidth, alignSelf: 'center', paddingHorizontal: Space.xl, gap: Space.xxl }}>
          {/* headline */}
          <View style={{ gap: 18, paddingTop: 6 }}>
            <View style={{ gap: 8 }}>
              <Text style={{ fontSize: 12, fontWeight: '600', letterSpacing: 0.9, textTransform: 'uppercase', color: closed ? t.muted : t.pri }}>
                {[closed ? 'La xiray' : null, c.category, c.location].filter(Boolean).join(' · ')}
              </Text>
              <Txt v="h1">{c.title}</Txt>
              {byline ? <Txt v="small">{byline}</Txt> : null}
            </View>
            <View style={{ aspectRatio: 3 / 2, borderRadius: 4, overflow: 'hidden', backgroundColor: t.surface3, marginHorizontal: -4 }}><Cover c={c} /></View>
            {c.summary ? <Txt v="lede">{c.summary}</Txt> : null}
          </View>

          {/* the ledger */}
          <View style={{ gap: 14 }}>
            <View>
              <Txt v="numBig">{moneyShort(raised, c.currency)}</Txt>
              <Txt v="small">{goal ? `laga ururiyay yoolka ${money(goal, c.currency)}` : 'la ururiyay'}</Txt>
            </View>
            {goal ? (
              <View style={{ gap: 8 }}>
                <Progress pct={pct} />
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Txt v="small">{Math.round(pct)}% la gaaray</Txt>
                  <Txt v="small">{pct >= 100 ? 'Yoolka waa la gaaray' : `${money(Math.max(0, goal - raised), c.currency)} ka maqan`}</Txt>
                </View>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', borderTopWidth: hair, borderBottomWidth: hair, borderColor: t.line2, paddingVertical: 12 }}>
              <Fact n={String(c.contributor_count || 0)} l="tabaruc" />
              <Fact n={moneyShort(spent, c.currency)} l="la bixiyay" rule />
              <Fact n={c.days_left != null ? String(c.days_left) : closed ? 'Xiran' : 'Furan'} l={c.days_left != null ? 'maalmood hadhay' : 'muddo'} rule />
            </View>
          </View>

          {/* what a gift does */}
          {impact.length && !closed ? (
            <View>
              <Txt v="eyebrow" style={{ marginBottom: 4 }}>Waxa tabarucaagu qabto</Txt>
              {impact.map((x, i) => (
                <Pressable key={x.amount} onPress={() => { tap(); give(Number(x.amount)); }} accessibilityRole="button" accessibilityLabel={`${moneyShort(x.amount, c.currency)}: ${x.label}`}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 14, borderTopWidth: i ? hair : 0, borderTopColor: t.line2, opacity: pressed ? 0.6 : 1 })}>
                  <Text style={{ width: 62, fontFamily: Fonts.serifMed, fontSize: 21, color: t.ink, fontVariant: ['tabular-nums', 'lining-nums'] }}>{moneyShort(x.amount, c.currency)}</Text>
                  <Text style={{ flex: 1, fontSize: 15.5, lineHeight: 21, color: t.ink2 }}>{x.label}</Text>
                  <Icon name="chevron" size={16} color={t.muted} />
                </Pressable>
              ))}
            </View>
          ) : null}

          {closed ? <Notice text={`Ololahan waa la xiray. ${c.closed_note || 'Mahadsanid cid kasta oo ka qayb qaadatay.'}`} /> : null}

          {/* the record */}
          <View style={{ gap: Space.lg }}>
            <Segmented<TabKey> value={tab} onChange={setTab} options={[
              ['story', 'Sheekada'], ['news', `War${updates.length ? ` ${updates.length}` : ''}`], ['gifts', `Bixiyayaal${gifts.length ? ` ${gifts.length}` : ''}`], ['spend', 'Kharash'],
            ]} />
            {tab === 'story' ? (
              <View style={{ gap: 14 }}>
                {(c.description || c.summary || 'Faahfaahin dheeraad ah weli lama qorin.').split(/\n{2,}/).map((p, i) => <Txt key={i}>{p.trim()}</Txt>)}
                {support.length ? (
                  <View style={{ gap: 18, marginTop: 10 }}>
                    <Txt v="eyebrow">Erayada taageerada</Txt>
                    {support.slice(0, 6).map((s) => (
                      <View key={s.id} style={{ borderLeftWidth: 2, borderLeftColor: t.line2, paddingLeft: 14, gap: 6 }}>
                        <Txt v="quote">“{s.message}”</Txt>
                        <Txt v="small">{s.name}</Txt>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            ) : tab === 'news' ? (
              updates.length ? (
                <View>
                  {updates.map((u, i) => (
                    <View key={u.id} style={{ paddingVertical: 16, borderTopWidth: i ? hair : 0, borderTopColor: t.line2, gap: 6 }}>
                      <Text style={{ fontSize: 12.5, color: u.kind === 'dhammays' ? t.ok : t.muted }}>
                        {soDate(u.happened_on || u.created_at)}{u.kind === 'dhammays' ? ' · Caddayn: la dhammeeyay' : ''}
                      </Text>
                      <Text style={{ fontFamily: Fonts.serifMed, fontSize: 19, lineHeight: 24, color: t.ink }}>{u.title}</Text>
                      {u.body ? <Txt>{u.body}</Txt> : null}
                      {u.photos?.length ? (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                          {u.photos.slice(0, 4).map((p) => <Image key={p} source={{ uri: publicFile(p)! }} style={{ width: '49%', aspectRatio: 4 / 3, borderRadius: 3 }} contentFit="cover" />)}
                        </View>
                      ) : null}
                      <Txt v="small">{[u.author_name ? `Waxaa qoray ${u.author_name}` : null, u.confirmed_by_name ? `waxaa xaqiijiyay ${u.confirmed_by_name}` : null].filter(Boolean).join(' · ')}</Txt>
                    </View>
                  ))}
                </View>
              ) : <Empty icon="report" title="Weli war lama daabicin" text="Raac ololaha si aad email u hesho marka war la daabaco." />
            ) : tab === 'gifts' ? (
              gifts.length ? <View>{gifts.map((g, i) => <GiftRow key={g.id} g={g} first={i === 0} sub={g.fund !== 'Guud' ? g.fund : undefined} />)}</View>
                : <Empty icon="heart" title="Noqo kii ugu horreeyay" text="Weli tabaruc lama diiwaan gelin." />
            ) : (
              spends.length ? (
                <View>
                  {spends.map((s, i) => (
                    <View key={s.id} style={{ paddingVertical: 14, borderTopWidth: i ? hair : 0, borderTopColor: t.line2, gap: 4 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
                        <Text style={{ flex: 1, fontSize: 16, color: t.ink, fontWeight: '500' }}>{s.title}</Text>
                        <Text style={{ fontSize: 15.5, fontWeight: '600', color: t.ink, fontVariant: ['tabular-nums'] }}>{money(s.amount, s.currency)}</Text>
                      </View>
                      <Txt v="small">{[soDate(s.spent_on), s.payee, s.fund === 'Zakada' ? `Zakat: ${s.zakat_category}` : null].filter(Boolean).join(' · ')}</Txt>
                      {s.description ? <Txt>{s.description}</Txt> : null}
                      {s.approved_by_name ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                          <Icon name="shield" size={14} color={t.ok} />
                          <Text style={{ color: t.ok, fontSize: 13 }}>Waxaa ansixiyay {s.approved_by_name}</Text>
                        </View>
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : <Empty icon="receipt" title="Weli kharash lama ansixin" text="Kharash kasta waxaa ansixiya xubin guddi oo aan ahayn qofka diiwaan geliyay." />
            )}
          </View>

          <Follow slug={c.slug} onDone={(m) => toast(m)} />

          <View style={{ flexDirection: 'row', gap: 22 }}>
            <Button title="Wadaag ololaha" kind="ghost" full={false} onPress={share} />
            <Button title="Koobi xiriirka" kind="ghost" full={false} onPress={async () => { await Clipboard.setStringAsync(url); toast('Xiriirka waa la koobiyeeyay'); }} />
          </View>

          <View>
            {org?.org_name ? <KV k="Ururka" v={`${org.org_name}${org.phone ? ' · ' + org.phone : ''}`} /> : null}
            <Txt v="small" style={{ borderTopWidth: hair, borderTopColor: t.line2, paddingTop: 12 }}>Kharash kasta waxaa ansixiya xubin guddi oo aan ahayn qofka diiwaan geliyay.</Txt>
          </View>
        </View>
      </ScrollView>

      {/* the one action */}
      {!closed ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: Math.max(ins.bottom, 10) + 4, paddingTop: 10, paddingHorizontal: Space.xl,
          borderTopWidth: hair, borderTopColor: t.line2, backgroundColor: t.bg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, maxWidth: MaxWidth, width: '100%', alignSelf: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16.5, fontWeight: '600', color: t.ink, fontVariant: ['tabular-nums'] }}>{moneyShort(raised, c.currency)}</Text>
              <Txt v="small">{goal ? `${Math.round(pct)}% ee yoolka` : `${c.contributor_count} tabaruc`}</Txt>
            </View>
            <Button title={org?.online_payments_enabled ? 'Bixi hadda' : 'Deeq bixi'} full={false} haptic="medium" onPress={() => give()} style={{ minWidth: 150 }} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function Fact({ n, l, rule }: { n: string; l: string; rule?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, paddingLeft: rule ? 14 : 0, marginLeft: rule ? 14 : 0, borderLeftWidth: rule ? hair : 0, borderLeftColor: t.line2 }}>
      <Text style={{ fontFamily: Fonts.serifMed, fontSize: 20, color: t.ink, fontVariant: ['tabular-nums', 'lining-nums'] }}>{n}</Text>
      <Text style={{ fontSize: 12.5, color: t.muted }}>{l}</Text>
    </View>
  );
}

function IconBtn({ icon, label, onPress, active }: { icon: IconName; label: string; onPress: () => void; active?: boolean }) {
  const t = useTheme();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!active }} hitSlop={6}
      style={({ pressed }) => ({ width: 42, height: 42, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}>
      <Icon name={icon} size={21} color={active ? t.pri : t.ink} width={active ? 2.3 : 1.7} />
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
    <View style={{ gap: 12, borderTopWidth: hair, borderTopColor: t.line2, paddingTop: Space.lg }}>
      <View style={{ gap: 4 }}>
        <Txt v="h3">La soco ololahan</Txt>
        <Txt v="small">Email marka ceel la qodo, cunto la qaybiyo ama lacag la isticmaalo. Ma jiro spam.</Txt>
      </View>
      {!done ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput value={email} onChangeText={(v) => { setEmail(v); setMsg(null); }} placeholder="Iimaylkaaga" placeholderTextColor={t.muted}
            keyboardType="email-address" autoCapitalize="none" autoComplete="email" accessibilityLabel="Iimaylkaaga"
            style={{ flex: 1, minHeight: 46, borderRadius: Radius.md, borderWidth: 1, borderColor: t.line2, paddingHorizontal: 14, fontSize: 16, color: t.ink, backgroundColor: t.surface }} />
          <Button title="La soco" kind="secondary" full={false} small loading={busy} onPress={submit} style={{ justifyContent: 'center' }} />
        </View>
      ) : null}
      {msg ? <Txt v="small" color={done ? t.pri : t.bad}>{msg}</Txt> : null}
    </View>
  );
}
