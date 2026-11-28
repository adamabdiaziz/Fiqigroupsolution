/**
 * Saamaynta — what your giving did. Brings together the gifts given on this
 * phone (their receipts) and, when signed in, the gifts recorded to your
 * account; then shows the campaigns they went to and those campaigns'
 * latest news and proofs of work. Read-only, from the public views plus
 * your own receipts — nobody else's gifts.
 */
import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { CampaignCard, CountUp } from '@/components/campaign';
import { Reactions } from '@/components/reactions';
import { Space } from '@/constants/theme';
import { type Campaign, type Update, useLoad } from '@/lib/api';
import { ago, money, moneyShort } from '@/lib/format';
import { receipts } from '@/lib/prefs';
import { useCounts } from '@/lib/reactions';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { tr } from '@/lib/i18n';
import { Icon } from '@/ui/icon';
import { Button, Card, Empty, Notice, Screen, SectionHead, Skeleton, Tag, Txt, useTheme } from '@/ui/kit';

type Gift = { key: string; amount: number; currency: string; fund: string; date: string; slug: string | null; campaign_id: string | null };

async function loadImpact(uid: string | null) {
  // 1. Gifts given on this phone (receipts it kept).
  const local = receipts.list().slice(0, 40);
  const fromReceipts = await Promise.all(local.map(async (r) => {
    const { data } = await supabase.rpc('receipt', { p_token: r.token });
    const x = (data as { amount: number; currency: string; fund: string; received_on: string; campaign_slug: string }[] | null)?.[0];
    return x ? { key: r.token, amount: Number(x.amount), currency: x.currency, fund: x.fund, date: x.received_on, slug: x.campaign_slug, campaign_id: null } as Gift : null;
  }));
  // 2. Gifts recorded to the signed-in account (the database shows a member only their own).
  let own: Gift[] = [];
  if (uid) {
    const { data } = await supabase.from('contributions').select('id, campaign_id, amount, currency, fund, received_on, receipt_token')
      .eq('profile_id', uid).eq('status', 'la helay').order('received_on', { ascending: false }).limit(300);
    own = (data || []).map((c: { id: string; campaign_id: string; amount: number; currency: string; fund: string; received_on: string; receipt_token: string | null }) =>
      ({ key: c.receipt_token || c.id, amount: Number(c.amount), currency: c.currency, fund: c.fund, date: c.received_on, slug: null, campaign_id: c.campaign_id }));
  }
  const seen = new Set<string>();
  const gifts = [...own, ...fromReceipts.filter(Boolean) as Gift[]].filter((g) => !seen.has(g.key) && seen.add(g.key));

  // 3. The campaigns, and what happened in them.
  const slugs = [...new Set(gifts.map((g) => g.slug).filter(Boolean))] as string[];
  const ids = [...new Set(gifts.map((g) => g.campaign_id).filter(Boolean))] as string[];
  const parts = [slugs.length ? `slug.in.(${slugs.map((s) => `"${s}"`).join(',')})` : null, ids.length ? `campaign_id.in.(${ids.join(',')})` : null].filter(Boolean).join(',');
  const camps = parts ? ((await supabase.from('campaign_totals').select('*').or(parts)).data || []) as Campaign[] : [];
  const updates = camps.length ? ((await supabase.from('campaign_updates_public').select('*').in('campaign_id', camps.map((c) => c.campaign_id))
    .order('created_at', { ascending: false }).limit(20)).data || []) as Update[] : [];
  return { gifts, camps, updates };
}

export default function Impact() {
  const t = useTheme();
  const { session } = useSession();
  const uid = session?.user.id ?? null;
  const { data, loading, refreshing, refresh, error } = useLoad(() => loadImpact(uid), [uid]);
  const counts = useCounts((data?.updates || []).map((u) => u.id));

  if (loading) return <Screen top><Skeleton h={120} r={20} /><Skeleton h={220} r={20} /></Screen>;
  const gifts = data?.gifts || [];
  if (!gifts.length) {
    return (
      <Screen top>
        <Empty icon="heart" title={tr('Halkan waxaad ku arki doontaa saamaynta deeqdaada', 'Your impact will show here')} text={tr('Marka aad wax bixiso, waxaad halkan ka arkaysaa ololayaasha aad taageertay iyo waxa lacagtaadu qabatay — sawirro iyo caddaymo.', 'Once you give, you’ll see the campaigns you backed and what your money did — photos and proof.')}>
          <Button title={tr('Bixi deeq', 'Give')} icon="heart" full={false} onPress={() => router.replace('/ololeyaasha')} />
        </Empty>
        {error ? <Notice tone="warn" text={error} /> : null}
      </Screen>
    );
  }

  const usd = gifts.filter((g) => g.currency !== 'SOS').reduce((s, g) => s + g.amount, 0);
  const sos = gifts.filter((g) => g.currency === 'SOS').reduce((s, g) => s + g.amount, 0);
  const year = String(new Date().getFullYear());
  const zakat = gifts.filter((g) => g.fund === 'Zakada' && g.date?.startsWith(year) && g.currency !== 'SOS').reduce((s, g) => s + g.amount, 0);
  const camps = data?.camps || [];
  const done = (data?.updates || []).filter((u) => u.kind === 'dhammays').length;

  return (
    <Screen top refreshing={refreshing} onRefresh={refresh}>
      <View style={{ gap: 6 }}>
        <Txt v="eyebrow">{tr('Saamaynta', 'Impact')}</Txt>
        <Txt v="display">{tr('Waad ku mahadsan tahay.', 'Thank you.')}</Txt>
        <Txt>{tr(`Deeqdaadu waxay gaartay ${camps.length} olole${done ? ` — ${done} shaqo oo la dhammeeyay ayaa caddayn sawir leh lagu soo daabacay` : ''}.`, `Your giving reached ${camps.length} campaign${camps.length === 1 ? '' : 's'}${done ? ` — ${done} finished with photo proof` : ''}.`)}</Txt>
      </View>

      <View style={{ flexDirection: 'row', gap: 16 }}>
        <View style={{ flex: 1.3, gap: 2 }}>
          <Text style={{ fontSize: 13, color: t.muted }}>{tr('Wadarta aad bixisay', 'Total given')}</Text>
          <CountUp value={usd} style={{ fontSize: 30, fontWeight: '800', color: t.ink, letterSpacing: -0.6, fontVariant: ['tabular-nums'] }} />
          {sos ? <Text style={{ fontSize: 13, color: t.muted }}>+ {money(sos, 'SOS')}</Text> : null}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 13, color: t.muted }}>{tr('Tabarucyo', 'Gifts')}</Text>
          <Text style={{ fontSize: 30, fontWeight: '800', color: t.ink, fontVariant: ['tabular-nums'] }}>{gifts.length}</Text>
        </View>
      </View>
      {zakat ? (
        <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Icon name="calc" size={22} color={t.ink} width={1.8} />
          <Txt style={{ flex: 1 }}>{tr('Zakada aad bixisay', 'Zakat you gave in')} {year}: <Text style={{ fontWeight: '700' }}>{moneyShort(zakat)}</Text></Txt>
        </Card>
      ) : null}

      {camps.length ? (
        <View style={{ gap: 12 }}>
          <SectionHead title={tr('Ololayaasha aad taageertay', 'Campaigns you backed')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: Space.xl }} style={{ marginRight: -Space.xl }}>
            {camps.map((c) => <CampaignCard key={c.campaign_id} c={c} wide />)}
          </ScrollView>
        </View>
      ) : null}

      <View style={{ gap: 12 }}>
        <SectionHead title={tr('Waxa lacagtaadu qabatay', 'What your money did')} />
        {(data?.updates || []).length ? (data!.updates).map((u) => (
          <Card key={u.id} onPress={() => router.push({ pathname: '/olole/[slug]', params: { slug: u.campaign_slug } })}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              {u.kind === 'dhammays' ? <Tag text={tr('✅ La dhammeeyay', '✅ Completed')} tone="ok" /> : <Tag text={tr('War', 'News')} tone="info" />}
              <Txt v="small">{ago(u.created_at)}</Txt>
            </View>
            <Txt v="h3">{u.title}</Txt>
            <Txt v="small" style={{ marginTop: 2 }}>{u.campaign_title}</Txt>
            {u.body ? <Txt style={{ marginTop: 6 }} numberOfLines={3}>{u.body}</Txt> : null}
            <View style={{ marginTop: 10 }}><Reactions id={u.id} counts={counts[u.id]} /></View>
          </Card>
        )) : <Notice text={tr('Ololayaasha aad taageertay weli war cusub ma soo dhigin. Riix “La soco” bogga ololaha si aad ogeysiis u hesho marka war yimaado.', 'The campaigns you backed haven’t posted news yet. Tap “Follow” on a campaign page to be notified when they do.')} />}
      </View>

      <Txt v="small" center>{tr(`Waxaa halkan ku jira tabarucyada taleefankan lagu bixiyay${uid ? ' iyo kuwa akoonkaaga lagu diiwaan geliyay' : ''}. Cid kale ma arki karto.`, `This shows gifts given on this phone${uid ? ' and those recorded to your account' : ''}. Nobody else can see it.`)}</Txt>
    </Screen>
  );
}
