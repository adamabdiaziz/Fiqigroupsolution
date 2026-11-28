/**
 * Hoyga — calm, and it tells you what you can do:
 *   header        the mark and the name — nothing else (account, country and
 *                 settings live in Aniga; the first-time country question is
 *                 the one suggestion below)
 *   greeting      "Asc, Amina" and one question: what would you like to do?
 *   search        one quiet search bar for campaigns, events and news
 *   actions       four clear choices, each with a line saying what it does
 *   next step     at most ONE suggestion, the most useful for this person:
 *                 choose your country → see your impact → give regularly
 *   then, only when there is something to show: stories, the community's
 *   money, the campaigns now, events, and the latest gifts.
 * No decorative photograph: the campaigns bring their own pictures.
 */
import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CampaignCard, CountUp, GiftRow } from '@/components/campaign';
import { CountryPrompt } from '@/components/country';
import { EventCard } from '@/components/events';
import { StoriesRow } from '@/components/stories';
import { MaxWidth, Radius, Space } from '@/constants/theme';
import { eventEnd, getCampaigns, getEvents, getRecentGifts, getUpdates, useLoad } from '@/lib/api';
import { mineFirst, useCountry } from '@/lib/country';
import { tr } from '@/lib/i18n';
import { receipts } from '@/lib/prefs';
import { givingPlan } from '@/lib/push';
import { useSession } from '@/lib/session';
import { Icon, type IconName } from '@/ui/icon';
import { Notice, Screen, SectionHead, Skeleton, tap, Txt, useTheme } from '@/ui/kit';

// [icon, title (so, en), what it does (so, en), where]
const ACTIONS: [IconName, [string, string], [string, string], Href][] = [
  ['heart', ['Bixi deeq', 'Give'], ['Taageer mashruuc furan — rasiid ayaad helaysaa', 'Support an open project — you get a receipt'], '/ololeyaasha'],
  ['hand', ['Codso caawimaad', 'Ask for help'], ['Caafimaad, cunto, hoy — guddiga ayaa eegaya', 'Health, food, shelter — the committee reviews it'], '/caawimaad'],
  ['people', ['Noqo mutadawac', 'Volunteer'], ['Waqtigaaga iyo xirfaddaada ayaa nolol beddela', 'Your time and skills change lives'], '/mutadawac'],
  ['calc', ['Xisaabi zakada', 'Work out your zakat'], ['Ogow inta laga rabo, kuna bixi meel la xisaabtamo', 'Know what’s due and give where it’s accounted for'], '/zakat'],
];

export default function Home() {
  const t = useTheme();
  const ins = useSafeAreaInsets();
  const { profile } = useSession();
  const { code, settled } = useCountry();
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
  const events = mineFirst((data?.events || []).filter((e) => eventEnd(e) >= new Date()), code).slice(0, 3);
  const first = profile?.full_name.split(' ')[0];
  const hasGiven = receipts.list().length > 0;

  // One suggestion at a time — the most useful for this person right now.
  const next = !settled ? 'country' : hasGiven && !givingPlan() ? 'plan' : hasGiven ? 'impact' : null;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh} pad={false}>
        <View style={{ width: '100%', maxWidth: MaxWidth, alignSelf: 'center', paddingTop: ins.top + 10, paddingHorizontal: Space.xl, gap: 28 }}>
          {/* header: the mark and the name */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 40 }}>
            <Image source={require('@/assets/images/mark.png')} style={{ width: 30, height: 30 }} contentFit="contain" />
            <Text style={{ fontSize: 19, fontWeight: '700', color: t.ink, letterSpacing: -0.3 }}>Fiqi Group</Text>
          </View>

          {/* greeting + the one question */}
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 15, color: t.muted }}>{first ? tr(`Asc, ${first}`, `Hi, ${first}`) : tr('Ku soo dhawoow', 'Welcome')}</Text>
            <Text style={{ fontSize: 30, lineHeight: 36, fontWeight: '700', letterSpacing: -0.6, color: t.ink }}>{tr('Maxaad maanta rabtaa?', 'What would you like to do today?')}</Text>
          </View>

          {/* one quiet search */}
          <Pressable onPress={() => { tap(); router.push('/raadi'); }} accessibilityRole="search" accessibilityLabel={tr('Raadi', 'Search')}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, paddingHorizontal: 16, borderRadius: Radius.pill, backgroundColor: t.surface2, opacity: pressed ? 0.7 : 1 })}>
            <Icon name="search" size={18} color={t.muted} width={2} />
            <Text style={{ fontSize: 15.5, color: t.muted }}>{tr('Raadi olole, munaasabad ama war', 'Search campaigns, events or news')}</Text>
          </Pressable>

          {/* four clear choices */}
          <View>
            {ACTIONS.map(([icon, [so, en], [sso, sen], to], i) => (
              <Pressable key={so} onPress={() => { tap(i === 0 ? 'medium' : 'light'); router.push(to); }} accessibilityRole="button" accessibilityLabel={tr(so, en)} accessibilityHint={tr(sso, sen)}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 13, borderTopWidth: i ? 1 : 0, borderTopColor: t.line, opacity: pressed ? 0.55 : 1 })}>
                <View style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: i === 0 ? t.ink : t.surface2 }}>
                  <Icon name={icon} size={21} color={i === 0 ? t.bg : t.ink} width={1.8} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontSize: 17, fontWeight: '600', color: t.ink }}>{tr(so, en)}</Text>
                  <Text numberOfLines={2} style={{ fontSize: 14, lineHeight: 19, color: t.muted }}>{tr(sso, sen)}</Text>
                </View>
                <Icon name="chevron" size={16} color={t.muted} width={1.8} />
              </Pressable>
            ))}
          </View>

          {/* at most one suggestion */}
          {next === 'country' ? <CountryPrompt /> : next === 'plan' ? (
            <Suggestion icon="calendar" title={tr('Ka dhig deeqdaada mid joogto ah', 'Make your giving regular')}
              text={tr('Bil walba, Jimce walba ama habeennada Ramadaan — waan ku xusuusinaynaa.', 'Monthly, on Fridays or the nights of Ramadan — we’ll remind you.')} to="/qorshe" />
          ) : next === 'impact' ? (
            <Suggestion icon="sparkle" title={tr('Eeg saamaynta deeqdaada', 'See your impact')}
              text={tr('Ololayaasha aad taageertay iyo waxa lacagtaadu qabatay.', 'The campaigns you backed and what your money did.')} to="/saamayn" />
          ) : null}

          {error ? <Notice tone="warn" text={error} /> : null}

          {/* the latest photos and proofs of work */}
          {data?.updates.length ? <StoriesRow updates={data.updates} country={code} /> : null}

          {/* the campaigns now */}
          <View style={{ gap: 14 }}>
            <SectionHead title={tr('Mashaariicda hadda', 'Projects now')} action={open.length ? tr('Dhammaan', 'See all') : undefined} onAction={() => router.push('/ololeyaasha')} />
            {loading ? <Skeleton h={260} r={Radius.lg} /> : open.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={292} decelerationRate="fast"
                contentContainerStyle={{ gap: 12, paddingRight: Space.xl }} style={{ marginRight: -Space.xl }}>
                {open.map((c) => <CampaignCard key={c.campaign_id} c={c} wide />)}
              </ScrollView>
            ) : (
              <Text style={{ fontSize: 15, lineHeight: 22, color: t.muted }}>
                {tr('Weli olole furan ma jiro. Marka mid la furo, halkan ayuu ka muuqanayaa — inta la ururiyay iyo halka ay lacagtu tagto.', 'No open campaign yet. When one opens it appears here — what’s raised and where the money goes.')}
              </Text>
            )}
          </View>

          {/* the community's money, in the open */}
          {raised ? (
            <View style={{ gap: 14 }}>
              <SectionHead title={tr('Lacagta bulshada', 'The community’s money')} />
              <View style={{ flexDirection: 'row', gap: 16 }}>
                <Figure label={tr('La helay', 'Raised')} value={raised} sub={`${gifts} ${tr('tabaruc', 'gifts')}`} />
                <Figure label={tr('La bixiyay', 'Spent')} value={spent} sub={tr('la ansixiyay', 'approved')} />
                <Figure label={tr('Haraaga', 'Balance')} value={raised - spent} sub={`${camps.length} ${tr('olole', 'campaigns')}`} />
              </View>
            </View>
          ) : null}

          {/* what's on */}
          {events.length ? (
            <View style={{ gap: 4 }}>
              <SectionHead title={tr('Munaasabadaha soo socda', 'Upcoming events')} action={tr('Dhammaan', 'See all')} onAction={() => router.push('/munaasabado')} />
              <View>{events.map((e, i) => <EventCard key={e.id} e={e} first={i === 0} />)}</View>
            </View>
          ) : null}

          {/* people giving */}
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

/** The one suggestion card: icon, a short title, one line, and where it goes. */
function Suggestion({ icon, title, text, to }: { icon: IconName; title: string; text: string; to: Href }) {
  const t = useTheme();
  return (
    <Pressable onPress={() => { tap(); router.push(to); }} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: Radius.xl, backgroundColor: t.surface2, opacity: pressed ? 0.7 : 1 })}>
      <Icon name={icon} size={22} color={t.ink} width={1.8} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="h3">{title}</Txt>
        <Text style={{ fontSize: 14, lineHeight: 19, color: t.muted }}>{text}</Text>
      </View>
      <Icon name="chevron" size={16} color={t.muted} width={1.8} />
    </Pressable>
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
