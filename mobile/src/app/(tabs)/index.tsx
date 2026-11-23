/**
 * Hoyga — the front door, kept short:
 *   header        logo, name, and your account (or "Soo gal")
 *   welcome       one photograph and one sentence
 *   actions       four round shortcuts: give, ask for help, volunteer, zakat
 *   ledger        the community's money as three plain figures
 *   campaigns     a swipeable row of photo cards
 *   latest gifts  a few rows, so you can see people giving
 * Categories live in the Ololeyaasha tab and news in Bulshada, so they are
 * not repeated here.
 */
import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CampaignCard, CountUp, GiftRow } from '@/components/campaign';
import { MaxWidth, Radius, Space } from '@/constants/theme';
import { getCampaigns, getRecentGifts, useLoad } from '@/lib/api';
import { can, useSession } from '@/lib/session';
import { Icon, type IconName } from '@/ui/icon';
import { Empty, Notice, Screen, SectionHead, Skeleton, tap, Txt, useTheme } from '@/ui/kit';

const ACTIONS: [IconName, string, Href][] = [
  ['heart', 'Bixi deeq', '/ololeyaasha'],
  ['hand', 'Caawimaad', '/caawimaad'],
  ['people', 'Mutadawac', '/mutadawac'],
  ['calc', 'Zakada', '/zakat'],
];

export default function Home() {
  const t = useTheme();
  const ins = useSafeAreaInsets();
  const { profile } = useSession();
  const { data, loading, refreshing, refresh, error } = useLoad(async () => {
    const [camps, gifts] = await Promise.all([getCampaigns(), getRecentGifts(4)]);
    return { camps, gifts };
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
      <View style={{ paddingTop: ins.top + 8, paddingHorizontal: Space.xl, width: '100%', maxWidth: MaxWidth, alignSelf: 'center', gap: 30 }}>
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
          <View style={{ aspectRatio: 3 / 2, borderRadius: Radius.xl, overflow: 'hidden', backgroundColor: t.surface2 }}>
            <Image source={require('@/assets/images/photos/hero.webp')} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={200} />
          </View>
          <View style={{ gap: 6 }}>
            <Txt v="display">{first && !staff ? `Asc, ${first}.` : 'Nabad, dhaqan iyo horumar bulsho.'}</Txt>
            <Txt>Deeq kasta waa la diiwaan geliyaa — qof walba wuu arki karaa halka ay tagto.</Txt>
          </View>
        </View>

        {/* shortcuts */}
        <View style={{ flexDirection: 'row', marginHorizontal: -6 }}>
          {ACTIONS.map(([icon, label, to], i) => (
            <Pressable key={label} onPress={() => { tap(i === 0 ? 'medium' : 'light'); router.push(to); }} accessibilityRole="button" accessibilityLabel={label}
              style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 8, opacity: pressed ? 0.6 : 1 })}>
              <View style={{ width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: i === 0 ? t.ink : t.surface2 }}>
                <Icon name={icon} size={23} color={i === 0 ? '#FFFFFF' : t.ink} width={1.8} />
              </View>
              <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '500', color: t.ink }}>{label}</Text>
            </Pressable>
          ))}
        </View>

        {error ? <Notice tone="warn" text={`${error} Hoos u jiid si aad mar kale isugu daydo.`} /> : null}

        {/* the open ledger */}
        {loading ? <Skeleton h={60} /> : raised ? (
          <View style={{ flexDirection: 'row', gap: 16 }}>
            <Figure label="La helay" value={raised} sub={`${gifts} tabaruc`} />
            <Figure label="La bixiyay" value={spent} sub="la ansixiyay" />
            <Figure label="Haraaga" value={raised - spent} sub={`${camps.length} olole`} />
          </View>
        ) : null}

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

        {/* latest gifts */}
        {data?.gifts.length ? (
          <View style={{ gap: 4 }}>
            <SectionHead title="Tabarucyadii ugu dambeeyay" />
            <View>{data.gifts.map((g, i) => <GiftRow key={g.id} g={g} sub={titles[g.campaign_id]} first={i === 0} />)}</View>
          </View>
        ) : null}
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
