/**
 * Hoyga — the front page. Set like a newspaper's: a masthead, one lead
 * photograph with a plain headline beneath it (never text over a face), the
 * open ledger in three figures, the campaigns as a lead story and rows, the
 * latest gifts as ledger lines, and the ways to take part as a simple list.
 * One green button on the screen; everything else is type and hairlines.
 */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CampaignCard, Caption, CountUp, GiftRow } from '@/components/campaign';
import { Fonts, MaxWidth, Space } from '@/constants/theme';
import { getCampaigns, getRecentGifts, getUpdates, useLoad } from '@/lib/api';
import { soDate } from '@/lib/format';
import { can, useSession } from '@/lib/session';
import { Icon } from '@/ui/icon';
import { Button, Empty, hair, ListRow, Notice, Screen, SectionHead, Skeleton, tap, Txt, useTheme } from '@/ui/kit';

const DAYS = ['Axad', 'Isniin', 'Talaado', 'Arbaco', 'Khamiis', 'Jimco', 'Sabti'];
const MONTHS = ['Janaayo', 'Febraayo', 'Maarso', 'Abriil', 'Maajo', 'Juun', 'Luulyo', 'Ogosto', 'Sebtembar', 'Oktoobar', 'Nofembar', 'Desembar'];
const today = () => { const d = new Date(); return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`; };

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
  const ranked = [...camps].sort((a, b) => (a.status === 'furan' ? 0 : 1) - (b.status === 'furan' ? 0 : 1) || Number(b.total_raised) - Number(a.total_raised));
  const [lead, ...rest] = ranked;
  const titles = Object.fromEntries(camps.map((c) => [c.campaign_id, c.title]));
  const staff = can.staff(profile);
  const who = staff ? 'Goobta shaqada' : profile ? profile.full_name.split(' ')[0] : 'Soo gal';

  return (
    <Screen refreshing={refreshing} onRefresh={refresh} pad={false}>
      <View style={{ paddingTop: ins.top + 10, paddingHorizontal: Space.xl, width: '100%', maxWidth: MaxWidth, alignSelf: 'center', gap: Space.xxl }}>
        {/* ---------------- masthead ---------------- */}
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Image source={require('@/assets/images/mark.png')} style={{ width: 28, height: 28 }} contentFit="contain" accessibilityIgnoresInvertColors />
            <Text style={{ flex: 1, fontFamily: Fonts.serifMed, fontSize: 21, color: t.ink, letterSpacing: -0.3 }}>Fiqi Group</Text>
            <Pressable onPress={() => { tap(); router.push(staff ? '/maamul' : profile ? '/aniga' : '/soo-gal'); }} accessibilityRole="button" hitSlop={10}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}>
              <Icon name={staff ? 'grid' : 'user'} size={17} color={t.ink} />
              <Text style={{ color: t.ink, fontSize: 14.5, fontWeight: '500' }}>{who}</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: hair, borderBottomWidth: hair, borderColor: t.line2, paddingVertical: 7 }}>
            <Text style={{ fontSize: 12.5, color: t.muted }}>{today()}</Text>
            <Text style={{ fontSize: 12.5, color: t.muted }}>Garasho Dhaqan iyo Guri Nabaddeed</Text>
          </View>
        </View>

        {/* ---------------- lead ---------------- */}
        <Animated.View entering={FadeIn.duration(320)} style={{ gap: 16 }}>
          <View>
            <View style={{ aspectRatio: 4 / 3, borderRadius: 4, overflow: 'hidden', backgroundColor: t.surface3 }}>
              <Image source={require('@/assets/images/photos/hero.webp')} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={200} />
            </View>
            <Caption>Odayaasha bulshada oo ku fadhiya kulan wadatashi.</Caption>
          </View>
          <Txt v="display">Nabad, dhaqan iyo horumar bulsho.</Txt>
          <Txt v="lede">Waxaan ururinaa deeqaha bulshada, waxaana si furan u muujinaa halka doolar kasta tago — qof walba wuu arki karaa.</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 4 }}>
            <Button title="Bixi deeq" full={false} onPress={() => router.push('/ololeyaasha')} haptic="medium" style={{ minWidth: 150 }} />
            <Button title="Codso caawimaad" kind="ghost" full={false} onPress={() => router.push('/caawimaad')} />
          </View>
        </Animated.View>

        {error ? <Notice tone="warn" text={`${error} Hoos u jiid si aad mar kale isugu daydo.`} /> : null}

        {/* ---------------- the open ledger ---------------- */}
        <View style={{ gap: 12 }}>
          <SectionHead eyebrow="Diiwaanka furan" title={raised ? 'Lacagta bulshada, illaa maanta' : 'Waxa aad ku kalsoonaan karto'} />
          {loading ? <Skeleton h={64} /> : raised ? (
            <View style={{ flexDirection: 'row' }}>
              <Figure label="La helay" value={raised} sub={`${gifts} tabaruc`} />
              <Figure label="La bixiyay" value={spent} sub="la ansixiyay" rule />
              <Figure label="Haraaga" value={raised - spent} sub={`${camps.length} olole`} rule />
            </View>
          ) : (
            <View>
              {['Tabaruc kasta wuxuu helaa rasiid lagu xaqiijin karo.', 'Kharash kasta waxaa ansixiya laba qof oo kala duwan.', 'Zakadu waa sanduuq gooni ah, lagama qaato kharash kale.'].map((line, i) => (
                <View key={line} style={{ flexDirection: 'row', gap: 14, paddingVertical: 11, borderTopWidth: i ? hair : 0, borderTopColor: t.line2 }}>
                  <Text style={{ fontFamily: Fonts.serifMed, fontSize: 17, color: t.muted, width: 16, fontVariant: ['tabular-nums'] }}>{i + 1}</Text>
                  <Text style={{ flex: 1, fontSize: 15.5, lineHeight: 22, color: t.ink }}>{line}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* ---------------- campaigns ---------------- */}
        <View style={{ gap: 16 }}>
          <SectionHead eyebrow="Ololeyaasha" title="Mashaariicda hadda" action="Dhammaan" onAction={() => router.push('/ololeyaasha')} />
          {loading ? <Skeleton h={320} /> : lead ? (
            <View>
              <CampaignCard c={lead} lead />
              <View style={{ marginTop: Space.lg }}>
                {rest.slice(0, 3).map((c) => <CampaignCard key={c.campaign_id} c={c} />)}
              </View>
            </View>
          ) : <Empty icon="flag" title="Ololaha ugu horreeya ayaa dhawaan furmaya" text="Olole kasta wuxuu muujinayaa inta la ururiyay, bixiyayaasha iyo kharash kasta oo la ansixiyay." />}
        </View>

        {/* ---------------- latest gifts ---------------- */}
        {data?.gifts.length ? (
          <View style={{ gap: 4 }}>
            <SectionHead eyebrow="Hadda" title="Tabarucyadii ugu dambeeyay" />
            <View style={{ marginTop: 4 }}>
              {data.gifts.map((g, i) => <GiftRow key={g.id} g={g} sub={titles[g.campaign_id]} first={i === 0} />)}
            </View>
          </View>
        ) : null}

        {/* ---------------- take part ---------------- */}
        <View style={{ gap: 4 }}>
          <SectionHead eyebrow="Ka qayb qaado" title="Siyaabaha aad u caawin karto" />
          <View style={{ marginTop: 4 }}>
            <ListRow first icon="heart" title="Bixi deeq" sub="Olole dooro — lacagtaada meesha ay tagto ayaad arkaysaa." onPress={() => router.push('/ololeyaasha')} />
            <ListRow icon="hand" title="Codso caawimaad" sub="Adiga ama qof aad taqaan — guddigu wuu eegayaa." onPress={() => router.push('/caawimaad')} />
            <ListRow icon="people" title="Noqo mutadawac" sub="Waqtigaaga iyo xirfaddaada." onPress={() => router.push('/mutadawac')} />
            <ListRow icon="calc" title="Xisaabi zakada" sub="Nisaabka iyo 2.5% — si fudud." onPress={() => router.push('/zakat')} />
            <ListRow icon="chat" title="Nala hadal" sub="Su’aal ama talo — waan ku soo jawaabaynaa." onPress={() => router.push('/wadahadal')} />
          </View>
        </View>

        {/* ---------------- community story ---------------- */}
        <Pressable onPress={() => { tap(); router.push('/bulshada'); }} accessibilityRole="button" style={({ pressed }) => ({ gap: 12, opacity: pressed ? 0.85 : 1 })}>
          <SectionHead eyebrow="Bulshada" title="Waxa ka socda bulshada" />
          <View>
            <View style={{ aspectRatio: 16 / 9, borderRadius: 4, overflow: 'hidden', backgroundColor: t.surface3 }}>
              <Image source={require('@/assets/images/photos/geel-juba.webp')} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={200} />
            </View>
            <Caption>Geel biyo cabbaya, Yontoy, Jubbada Hoose. Sawir: UN Photo (PD).</Caption>
          </View>
          <Txt v="body">Warka mashaariicda, guulaha la gaaray iyo erayada taageerada ee bulshada.</Txt>
        </Pressable>

        {/* ---------------- updates ---------------- */}
        {data?.updates.length ? (
          <View style={{ gap: 4 }}>
            <SectionHead eyebrow="Warka" title="Horumarka ololayaasha" />
            {data.updates.map((u, i) => (
              <Pressable key={u.id} onPress={() => { tap(); router.push({ pathname: '/olole/[slug]', params: { slug: u.campaign_slug } }); }}
                style={({ pressed }) => ({ flexDirection: 'row', gap: 14, paddingVertical: 14, borderTopWidth: i ? hair : 0, borderTopColor: t.line2, opacity: pressed ? 0.7 : 1 })}>
                <Text style={{ width: 64, fontSize: 12.5, color: t.muted, fontVariant: ['tabular-nums'], paddingTop: 2 }}>{soDate(u.happened_on || u.created_at)}</Text>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ fontSize: 16, lineHeight: 22, color: t.ink, fontWeight: '500' }}>{u.title}</Text>
                  <Text numberOfLines={1} style={{ fontSize: 13.5, color: u.kind === 'dhammays' ? t.ok : t.muted }}>{u.kind === 'dhammays' ? 'La dhammeeyay · ' : ''}{u.campaign_title}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}

        <Text style={{ fontSize: 12.5, color: t.muted, borderTopWidth: hair, borderTopColor: t.line2, paddingTop: 12 }}>
          Tirooyinka waxaa si toos ah looga keenay diiwaanka Fiqi Group.
        </Text>
      </View>
    </Screen>
  );
}

function Figure({ label, value, sub, rule }: { label: string; value: number; sub: string; rule?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, gap: 2, paddingLeft: rule ? 14 : 0, marginLeft: rule ? 14 : 0, borderLeftWidth: rule ? hair : 0, borderLeftColor: t.line2 }}>
      <Text style={{ fontSize: 12.5, color: t.muted }}>{label}</Text>
      <CountUp value={value} style={{ fontFamily: Fonts.serifMed, fontSize: 26, lineHeight: 31, color: t.ink, letterSpacing: -0.5, fontVariant: ['tabular-nums', 'lining-nums'] }} />
      <Text numberOfLines={1} style={{ fontSize: 12, color: t.muted }}>{sub}</Text>
    </View>
  );
}
