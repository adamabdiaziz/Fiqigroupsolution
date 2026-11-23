/**
 * Hoyga — the front door, clean and native (Airbnb-style): a short header,
 * a large photograph with the headline underneath, two clear actions, the
 * money as plain figures, categories as chips, campaigns as a swipeable row
 * of photo cards, then the ways to take part, latest gifts and news as
 * simple rows. No boxes; space and thin lines do the separating.
 */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CampaignCard, Caption, CountUp, GiftRow } from '@/components/campaign';
import { MaxWidth, Radius, Space } from '@/constants/theme';
import { getCampaigns, getRecentGifts, getUpdates, useLoad } from '@/lib/api';
import { soDate } from '@/lib/format';
import { can, useSession } from '@/lib/session';
import { Icon, type IconName } from '@/ui/icon';
import { Button, Empty, hair, ListRow, Notice, Screen, SectionHead, Skeleton, tap, Txt, useTheme } from '@/ui/kit';

const CATS: [string, IconName][] = [['Biyo', 'water'], ['Caafimaad', 'heart'], ['Cunto', 'inbox'], ['Hoy', 'home'], ['Waxbarasho', 'report'], ['Nabad', 'shield']];

export default function Home() {
  const t = useTheme();
  const ins = useSafeAreaInsets();
  const { profile } = useSession();
  const { data, loading, refreshing, refresh, error } = useLoad(async () => {
    const [camps, gifts, updates] = await Promise.all([getCampaigns(), getRecentGifts(5), getUpdates(3)]);
    return { camps, gifts, updates };
  });
  const camps = data?.camps || [];
  const raised = camps.reduce((s, c) => s + Number(c.total_raised || 0), 0);
  const spent = camps.reduce((s, c) => s + Number(c.total_spent || 0), 0);
  const gifts = camps.reduce((s, c) => s + Number(c.contributor_count || 0), 0);
  const open = [...camps].sort((a, b) => (a.status === 'furan' ? 0 : 1) - (b.status === 'furan' ? 0 : 1) || Number(b.total_raised) - Number(a.total_raised)).slice(0, 6);
  const titles = Object.fromEntries(camps.map((c) => [c.campaign_id, c.title]));
  const staff = can.staff(profile);
  const first = profile?.full_name.split(' ')[0];

  return (
    <Screen refreshing={refreshing} onRefresh={refresh} pad={false}>
      <View style={{ paddingTop: ins.top + 8, paddingHorizontal: Space.xl, width: '100%', maxWidth: MaxWidth, alignSelf: 'center', gap: 28 }}>
        {/* header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Image source={require('@/assets/images/mark.png')} style={{ width: 30, height: 30 }} contentFit="contain" />
          <Text style={{ flex: 1, fontSize: 19, fontWeight: '700', color: t.ink, letterSpacing: -0.3 }}>Fiqi Group</Text>
          <Pressable onPress={() => { tap(); router.push(staff ? '/maamul' : profile ? '/aniga' : '/soo-gal'); }} accessibilityRole="button" hitSlop={8}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 36, borderRadius: Radius.pill, backgroundColor: t.surface2, opacity: pressed ? 0.7 : 1 })}>
            <Icon name={staff ? 'grid' : 'user'} size={16} color={t.ink} width={1.9} />
            <Text style={{ fontSize: 14, fontWeight: '600', color: t.ink }}>{staff ? 'Goobta shaqada' : first || 'Soo gal'}</Text>
          </Pressable>
        </View>

        {/* welcome */}
        <View style={{ gap: 14 }}>
          <View style={{ aspectRatio: 4 / 3, borderRadius: Radius.xl, overflow: 'hidden', backgroundColor: t.surface2 }}>
            <Image source={require('@/assets/images/photos/hero.webp')} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={200} />
          </View>
          <View style={{ gap: 6 }}>
            <Txt v="display">Nabad, dhaqan iyo horumar bulsho.</Txt>
            <Txt>Deeq kasta waa la diiwaan geliyaa — qof walba wuu arki karaa halka ay tagto.</Txt>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Bixi deeq" haptic="medium" full={false} style={{ flex: 1 }} onPress={() => router.push('/ololeyaasha')} />
            <Button title="Caawimaad" kind="secondary" full={false} style={{ flex: 1 }} onPress={() => router.push("/caawimaad")} />
          </View>
        </View>

        {error ? <Notice tone="warn" text={`${error} Hoos u jiid si aad mar kale isugu daydo.`} /> : null}

        {/* the open ledger */}
        <View style={{ gap: 14 }}>
          <SectionHead title={raised ? 'Lacagta bulshada' : 'Waxa aad ku kalsoonaan karto'} />
          {loading ? <Skeleton h={60} /> : raised ? (
            <View style={{ flexDirection: 'row', gap: 16 }}>
              <Figure label="La helay" value={raised} sub={`${gifts} tabaruc`} />
              <Figure label="La bixiyay" value={spent} sub="la ansixiyay" />
              <Figure label="Haraaga" value={raised - spent} sub={`${camps.length} olole`} />
            </View>
          ) : (
            <View>
              {([['receipt', 'Rasiid tabaruc kasta', 'Waad hubin kartaa in lacagtaadu timid.'],
                ['checkCircle', 'Laba qof ayaa ansixiya', 'Kharash kasta — qof aan diiwaan gelin ayaa ogolaada.'],
                ['shield', 'Zakadu waa gooni', 'Sanduuq u gaar ah, siddeedda qaybood oo keliya.']] as const).map(([ic, title, sub], i) => (
                <ListRow key={title} first={i === 0} icon={ic} title={title} sub={sub} />
              ))}
            </View>
          )}
        </View>

        {/* categories */}
        <View style={{ gap: 12 }}>
          <SectionHead title="Qaybaha" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: Space.xl }} style={{ marginRight: -Space.xl }}>
            {CATS.map(([name, icon]) => (
              <Pressable key={name} accessibilityRole="button" accessibilityLabel={name} onPress={() => { tap(); router.push({ pathname: '/ololeyaasha', params: { qayb: name } }); }}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, paddingHorizontal: 15, borderRadius: Radius.pill, backgroundColor: t.surface2, opacity: pressed ? 0.7 : 1 })}>
                <Icon name={icon} size={17} color={t.ink} width={1.8} />
                <Text style={{ fontSize: 14.5, fontWeight: '500', color: t.ink }}>{name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* campaigns */}
        <View style={{ gap: 14 }}>
          <SectionHead title="Mashaariicda hadda" action="Dhammaan" onAction={() => router.push('/ololeyaasha')} />
          {loading ? <Skeleton h={300} r={Radius.lg} /> : open.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={292} decelerationRate="fast"
              contentContainerStyle={{ gap: 12, paddingRight: Space.xl }} style={{ marginRight: -Space.xl }}>
              {open.map((c) => <CampaignCard key={c.campaign_id} c={c} wide />)}
            </ScrollView>
          ) : <Empty icon="flag" title="Ololaha ugu horreeya ayaa dhawaan furmaya" text="Olole kasta wuxuu muujinayaa inta la ururiyay, bixiyayaasha iyo kharash kasta oo la ansixiyay." />}
        </View>

        {/* take part */}
        <View style={{ gap: 4 }}>
          <SectionHead title="Ka qayb qaado" />
          <View>
            <ListRow first icon="heart" title="Bixi deeq" sub="Taageer olole — rasiid ayaad helaysaa" onPress={() => router.push('/ololeyaasha')} />
            <ListRow icon="hand" title="Codso caawimaad" sub="Adiga ama qof aad taqaan" onPress={() => router.push('/caawimaad')} />
            <ListRow icon="people" title="Noqo mutadawac" sub="Waqtigaaga iyo xirfaddaada" onPress={() => router.push('/mutadawac')} />
            <ListRow icon="calc" title="Xisaabi zakada" sub="Nisaabka iyo 2.5%" onPress={() => router.push('/zakat')} />
          </View>
        </View>

        {/* latest gifts */}
        {data?.gifts.length ? (
          <View style={{ gap: 4 }}>
            <SectionHead title="Tabarucyadii ugu dambeeyay" />
            <View>{data.gifts.map((g, i) => <GiftRow key={g.id} g={g} sub={titles[g.campaign_id]} first={i === 0} />)}</View>
          </View>
        ) : null}

        {/* community */}
        <Pressable onPress={() => { tap(); router.push('/bulshada'); }} accessibilityRole="button" style={({ pressed }) => ({ gap: 12, opacity: pressed ? 0.8 : 1 })}>
          <SectionHead title="Bulshada" action="Fur" onAction={() => router.push('/bulshada')} />
          <View>
            <View style={{ aspectRatio: 16 / 9, borderRadius: Radius.lg, overflow: 'hidden', backgroundColor: t.surface2 }}>
              <Image source={require('@/assets/images/photos/geel-juba.webp')} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={200} />
            </View>
            <Caption>Geel biyo cabbaya, Yontoy, Jubbada Hoose. Sawir: UN Photo (PD).</Caption>
          </View>
          <Txt>Warka mashaariicda, guulaha la gaaray iyo erayada taageerada.</Txt>
        </Pressable>

        {/* news */}
        {data?.updates.length ? (
          <View style={{ gap: 4 }}>
            <SectionHead title="Warka" />
            {data.updates.map((u, i) => (
              <Pressable key={u.id} onPress={() => { tap(); router.push({ pathname: '/olole/[slug]', params: { slug: u.campaign_slug } }); }}
                style={({ pressed }) => ({ paddingVertical: 14, gap: 3, borderTopWidth: i ? hair : 0, borderTopColor: t.line2, opacity: pressed ? 0.6 : 1 })}>
                <Text style={{ fontSize: 13, color: t.muted }}>{soDate(u.happened_on || u.created_at)}{u.kind === 'dhammays' ? ' · La dhammeeyay' : ''}</Text>
                <Text style={{ fontSize: 16, fontWeight: '600', color: t.ink }}>{u.title}</Text>
                <Text numberOfLines={1} style={{ fontSize: 14, color: t.muted }}>{u.campaign_title}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <Txt v="small" center>Tirooyinka waxaa si toos ah looga keenay diiwaanka Fiqi Group.</Txt>
      </View>
    </Screen>
  );
}

function Figure({ label, value, sub }: { label: string; value: number; sub: string }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={{ fontSize: 13, color: t.muted }}>{label}</Text>
      <CountUp value={value} style={{ fontSize: 22, fontWeight: '700', color: t.ink, letterSpacing: -0.4, fontVariant: ['tabular-nums'] }} />
      <Text numberOfLines={1} style={{ fontSize: 12.5, color: t.muted }}>{sub}</Text>
    </View>
  );
}
