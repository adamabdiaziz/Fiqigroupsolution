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
import { CountryChip, CountryPrompt } from '@/components/country';
import { StoriesRow } from '@/components/stories';
import { EventCard } from '@/components/events';
import { MaxWidth, Radius, Space } from '@/constants/theme';
import { eventEnd, getCampaigns, getEvents, getRecentGifts, getUpdates, useLoad } from '@/lib/api';
import { receipts } from '@/lib/prefs';
import { givingPlan } from '@/lib/push';
import { mineFirst, useCountry } from '@/lib/country';
import { can, useSession } from '@/lib/session';
import { tr } from '@/lib/i18n';
import { Icon, type IconName } from '@/ui/icon';
import { Empty, Notice, Screen, SectionHead, Skeleton, tap, Txt, useTheme } from '@/ui/kit';

// [icon, Somali, English, where]: the label is picked when the screen draws, so it follows the language.
const ACTIONS: [IconName, string, string, Href][] = [
  ['heart', 'Bixi deeq', 'Give', '/ololeyaasha'],
  ['hand', 'Caawimaad', 'Get help', '/caawimaad'],
  ['people', 'Mutadawac', 'Volunteer', '/mutadawac'],
  ['calc', 'Zakada', 'Zakat', '/zakat'],
];

export default function Home() {
  const t = useTheme();
  const ins = useSafeAreaInsets();
  const { profile } = useSession();
  const { code } = useCountry();
  const { data, loading, refreshing, refresh, error } = useLoad(async () => {
    const [camps, gifts, updates, events] = await Promise.all([getCampaigns(), getRecentGifts(4), getUpdates(60).catch(() => []), getEvents().catch(() => [])]);
    return { camps, gifts, updates, events };
  }, [], 'hoyga');
  const camps = data?.camps || [];
  const raised = camps.reduce((s, c) => s + Number(c.total_raised || 0), 0);
  const spent = camps.reduce((s, c) => s + Number(c.total_spent || 0), 0);
  const gifts = camps.reduce((s, c) => s + Number(c.contributor_count || 0), 0);
  // Open campaigns first, then the best-funded — the person's country before the rest.
  const open = mineFirst([...camps].sort((a, b) => (a.status === 'furan' ? 0 : 1) - (b.status === 'furan' ? 0 : 1) || Number(b.total_raised) - Number(a.total_raised)), code).slice(0, 6);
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
          <Pressable onPress={() => { tap(); router.push('/raadi'); }} accessibilityRole="button" accessibilityLabel={tr('Raadi', 'Search')} hitSlop={8}
            style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface2, opacity: pressed ? 0.7 : 1 })}>
            <Icon name="search" size={17} color={t.ink} width={2} />
          </Pressable>
          <CountryChip />
          <Pressable onPress={() => { tap(); router.push(staff ? '/maamul' : profile ? '/aniga' : '/soo-gal'); }} accessibilityRole="button" hitSlop={8}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 36, borderRadius: Radius.pill, backgroundColor: t.surface2, opacity: pressed ? 0.7 : 1 })}>
            <Icon name={staff ? 'grid' : 'user'} size={16} color={t.ink} width={1.9} />
            <Text style={{ fontSize: 14, fontWeight: '600', color: t.ink }}>{staff ? tr('Goobta shaqada', 'Workspace') : first || tr('Soo gal', 'Sign in')}</Text>
          </Pressable>
        </View>

        {/* stories: the latest photos and proofs of work, one circle per campaign */}
        {data?.updates.length ? <StoriesRow updates={data.updates} country={code} /> : null}

        {/* welcome */}
        <View style={{ gap: 14 }}>
          <View style={{ aspectRatio: 3 / 2, borderRadius: Radius.xl, overflow: 'hidden', backgroundColor: t.surface2 }}>
            <Image source={require('@/assets/images/photos/hero.webp')} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={200} />
          </View>
          <View style={{ gap: 6 }}>
            <Txt v="display">{first && !staff ? tr(`Asc, ${first}.`, `Hi, ${first}.`) : tr('Nabad, dhaqan iyo horumar bulsho.', 'Peace, culture and community progress.')}</Txt>
            <Txt>{tr('Deeq kasta waa la diiwaan geliyaa — qof walba wuu arki karaa halka ay tagto.', 'Every gift is recorded — anyone can see where it goes.')}</Txt>
          </View>
        </View>

        {/* shortcuts */}
        <View style={{ flexDirection: 'row', marginHorizontal: -6 }}>
          {ACTIONS.map(([icon, so, en, to], i) => { const label = tr(so, en); return (
            <Pressable key={label} onPress={() => { tap(i === 0 ? 'medium' : 'light'); router.push(to); }} accessibilityRole="button" accessibilityLabel={label}
              style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 8, opacity: pressed ? 0.6 : 1 })}>
              <View style={{ width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: i === 0 ? t.ink : t.surface2 }}>
                <Icon name={icon} size={23} color={i === 0 ? '#FFFFFF' : t.ink} width={1.8} />
              </View>
              <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '500', color: t.ink }}>{label}</Text>
            </Pressable>
          ); })}
        </View>

        <CountryPrompt />

        {/* someone who has given: what their giving did */}
        {receipts.list().length || profile ? (
          <Pressable onPress={() => { tap(); router.push('/saamayn'); }} accessibilityRole="button"
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: Radius.xl, backgroundColor: t.surface2, opacity: pressed ? 0.7 : 1 })}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.ink, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="sparkle" size={21} color="#FFFFFF" width={1.8} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '600', color: t.ink }}>{tr('Saamaynta deeqdaada', 'Your impact')}</Text>
              <Text style={{ fontSize: 13.5, color: t.muted }}>{tr('Ololayaasha aad taageertay iyo waxa lacagtaadu qabatay', 'Campaigns you backed and what your money did')}</Text>
            </View>
            <Icon name="chevron" size={16} color={t.muted} width={1.8} />
          </Pressable>
        ) : null}

        {error ? <Notice tone="warn" text={`${error} Hoos u jiid si aad mar kale isugu daydo.`} /> : null}

        {/* the open ledger */}
        {loading ? <Skeleton h={60} /> : raised ? (
          <View style={{ flexDirection: 'row', gap: 16 }}>
            <Figure label={tr('La helay', 'Raised')} value={raised} sub={`${gifts} ${tr('tabaruc', 'gifts')}`} />
            <Figure label={tr('La bixiyay', 'Spent')} value={spent} sub={tr('la ansixiyay', 'approved')} />
            <Figure label={tr('Haraaga', 'Balance')} value={raised - spent} sub={`${camps.length} ${tr('olole', 'campaigns')}`} />
          </View>
        ) : null}

        {/* campaigns */}
        <View style={{ gap: 14 }}>
          <SectionHead title={tr('Mashaariicda hadda', 'Projects now')} action={tr('Dhammaan', 'See all')} onAction={() => router.push('/ololeyaasha')} />
          {loading ? <Skeleton h={300} r={Radius.lg} /> : open.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={292} decelerationRate="fast"
              contentContainerStyle={{ gap: 12, paddingRight: Space.xl }} style={{ marginRight: -Space.xl }}>
              {open.map((c) => <CampaignCard key={c.campaign_id} c={c} wide />)}
            </ScrollView>
          ) : <Empty icon="flag" title={tr('Ololaha ugu horreeya ayaa dhawaan furmaya', 'The first campaign opens soon')} text={tr('Olole kasta wuxuu muujinayaa inta la ururiyay, bixiyayaasha iyo kharash kasta oo la ansixiyay.', 'Every campaign shows what was raised, who gave and every approved expense.')} />}
        </View>

        {/* regular giving: the single biggest thing for a community's work */}
        {!givingPlan() ? (
          <Pressable onPress={() => { tap(); router.push('/qorshe'); }} accessibilityRole="button"
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: Radius.xl, borderWidth: 1.5, borderColor: t.line2, opacity: pressed ? 0.7 : 1 })}>
            <Icon name="calendar" size={22} color={t.ink} width={1.8} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '600', color: t.ink }}>{tr('Deeq joogto ah — xitaa mid yar', 'Give regularly — even a little')}</Text>
              <Text style={{ fontSize: 13.5, color: t.muted }}>{tr('Bil walba, Jimce walba ama habeennada Ramadaan', 'Monthly, every Friday or the nights of Ramadan')}</Text>
            </View>
            <Icon name="chevron" size={16} color={t.muted} width={1.8} />
          </Pressable>
        ) : null}

        {/* what's on: the next events, the person's country first */}
        {(() => {
          const next = mineFirst((data?.events || []).filter((e) => eventEnd(e) >= new Date()), code).slice(0, 3);
          return next.length ? (
            <View style={{ gap: 4 }}>
              <SectionHead title={tr('Munaasabadaha soo socda', 'Upcoming events')} action={tr('Dhammaan', 'See all')} onAction={() => router.push('/munaasabado')} />
              <View>{next.map((e, i) => <EventCard key={e.id} e={e} first={i === 0} />)}</View>
            </View>
          ) : null;
        })()}

        {/* latest gifts */}
        {data?.gifts.length ? (
          <View style={{ gap: 4 }}>
            <SectionHead title={tr('Tabarucyadii ugu dambeeyay', 'Latest gifts')} />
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
