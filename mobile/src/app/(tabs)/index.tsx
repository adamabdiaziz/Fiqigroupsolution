/**
 * Hoyga — the front door, bright and tactile: a solid Fiqi-green welcome
 * card with the community photo and the two main actions, the open ledger
 * as three coloured figure tiles, category keys, campaigns as big photo
 * cards, the ways to take part as chunky tiles, the latest gifts and news.
 */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CampaignCard, Caption, CountUp, GiftRow } from '@/components/campaign';
import { catColor, Fonts, MaxWidth, Radius, Space } from '@/constants/theme';
import { getCampaigns, getRecentGifts, getUpdates, useLoad } from '@/lib/api';
import { soDate } from '@/lib/format';
import { can, useSession } from '@/lib/session';
import { Icon, type IconName } from '@/ui/icon';
import { Button, Card, Empty, IconTile, Notice, Screen, SectionHead, Skeleton, Tactile, tap, Txt, useTheme } from '@/ui/kit';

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
      <View style={{ paddingTop: ins.top + 10, paddingHorizontal: Space.xl, width: '100%', maxWidth: MaxWidth, alignSelf: 'center', gap: Space.xxl }}>
        {/* ---------------- header ---------------- */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Image source={require('@/assets/images/mark.png')} style={{ width: 34, height: 34 }} contentFit="contain" />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: Fonts.black, fontSize: 20, color: t.ink }}>Fiqi Group</Text>
            <Text numberOfLines={1} style={{ fontFamily: Fonts.bold, fontSize: 12.5, color: t.muted }}>{first ? `Asc, ${first}` : 'Garasho Dhaqan iyo Guri Nabaddeed'}</Text>
          </View>
          <Button title={staff ? 'Goobta shaqada' : profile ? 'Aniga' : 'Soo gal'} kind="secondary" small full={false}
            onPress={() => router.push(staff ? '/maamul' : profile ? '/aniga' : '/soo-gal')} />
        </View>

        {/* ---------------- welcome ---------------- */}
        <Animated.View entering={FadeInDown.duration(320)}>
          <View style={{ backgroundColor: t.surface, borderRadius: Radius.xl, borderWidth: 1.5, borderColor: t.line, borderBottomWidth: 4.5, padding: 10, gap: 14 }}>
            <View style={{ aspectRatio: 16 / 10, borderRadius: Radius.lg, overflow: 'hidden', backgroundColor: t.surface2 }}>
              <Image source={require('@/assets/images/photos/hero.webp')} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={200} />
            </View>
            <View style={{ paddingHorizontal: 8, gap: 8 }}>
              <Text style={{ fontFamily: Fonts.black, fontSize: 27, lineHeight: 32, color: t.ink, letterSpacing: -0.4 }}>Nabad, dhaqan iyo horumar bulsho.</Text>
              <Text style={{ fontSize: 15.5, lineHeight: 22, color: t.ink2 }}>Deeq kasta waa la diiwaan geliyaa — qof walba wuu arki karaa halka ay tagto.</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 4, paddingBottom: 6 }}>
              <Button title="Bixi deeq" icon="heart" haptic="medium" full={false} style={{ flex: 1 }} onPress={() => router.push('/ololeyaasha')} />
              <Tactile onPress={() => router.push('/caawimaad')} color="#FFFFFF" edge={t.line2} border={t.line2} radius={Radius.md} label="Codso caawimaad" style={{ flex: 1 }}>
                <View style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12 }}>
                  <Icon name="hand" size={19} color={t.pri2} width={2.2} />
                  <Text numberOfLines={1} style={{ fontFamily: Fonts.heavy, fontSize: 16, color: t.pri2 }}>Caawimaad</Text>
                </View>
              </Tactile>
            </View>
          </View>
        </Animated.View>

        {error ? <Notice tone="warn" text={`${error} Hoos u jiid si aad mar kale isugu daydo.`} /> : null}

        {/* ---------------- the open ledger ---------------- */}
        <View style={{ gap: 12 }}>
          <SectionHead eyebrow="Diiwaanka furan" title={raised ? 'Lacagta bulshada' : 'Waxa aad ku kalsoonaan karto'} />
          {loading ? <Skeleton h={96} /> : raised ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Figure label="La helay" value={raised} sub={`${gifts} tabaruc`} bg={t.surface2} fg={t.pri2} />
              <Figure label="La bixiyay" value={spent} sub="la ansixiyay" bg={t.surface2} fg={t.muted} />
              <Figure label="Haraaga" value={raised - spent} sub={`${camps.length} olole`} bg={t.surface2} fg={t.muted} />
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {([['receipt', 'Rasiid tabaruc kasta', 'Waad hubin kartaa in lacagtaadu timid.', 'Biyo'],
                ['checkCircle', 'Laba qof ayaa ansixiya', 'Kharash kasta — qof aan diiwaan gelin ayaa ogolaada.', 'Kale'],
                ['shield', 'Zakadu waa gooni', 'Sanduuq u gaar ah, siddeedda qaybood oo keliya.', 'Cunto']] as const).map(([ic, title, sub, cat]) => (
                <Card key={title} pad={14}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                    <IconTile icon={ic} cat={cat} size={42} />
                    <View style={{ flex: 1 }}>
                      <Txt v="h3">{title}</Txt>
                      <Txt v="small">{sub}</Txt>
                    </View>
                  </View>
                </Card>
              ))}
            </View>
          )}
        </View>

        {/* ---------------- categories ---------------- */}
        <View style={{ gap: 12 }}>
          <SectionHead eyebrow="Qaybaha" title="Maxaad taageeri lahayd?" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingRight: Space.xl, paddingVertical: 2 }} style={{ marginRight: -Space.xl }}>
            {CATS.map(([name, icon]) => {
              const cc = catColor(name);
              return (
                <Pressable key={name} accessibilityRole="button" accessibilityLabel={name} onPress={() => { tap(); router.push({ pathname: '/ololeyaasha', params: { qayb: name } }); }}
                  style={{ alignItems: 'center', gap: 7, width: 68 }}>
                  {({ pressed }) => (
                    <>
                      <View style={{ paddingTop: pressed ? 4 : 0 }}>
                        <View style={{ width: 62, height: 62, borderRadius: 20, backgroundColor: cc.soft, borderWidth: 1.5, borderColor: '#D5E9DC', borderBottomWidth: pressed ? 1.5 : 4, alignItems: 'center', justifyContent: 'center' }}>
                          <Icon name={icon} size={27} color={cc.edge} width={2} />
                        </View>
                      </View>
                      <Text numberOfLines={1} style={{ fontFamily: Fonts.heavy, fontSize: 12.5, color: t.ink2 }}>{name}</Text>
                    </>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* ---------------- campaigns ---------------- */}
        <View style={{ gap: 14 }}>
          <SectionHead eyebrow="Ololeyaasha" title="Mashaariicda hadda" action="Dhammaan" onAction={() => router.push('/ololeyaasha')} />
          {loading ? <Skeleton h={300} r={Radius.xl} /> : open.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={304} decelerationRate="fast"
              contentContainerStyle={{ gap: 12, paddingRight: Space.xl, paddingBottom: 4 }} style={{ marginRight: -Space.xl }}>
              {open.map((c) => <CampaignCard key={c.campaign_id} c={c} wide />)}
            </ScrollView>
          ) : <Card><Empty icon="flag" title="Ololaha ugu horreeya ayaa dhawaan furmaya" text="Olole kasta wuxuu muujinayaa inta la ururiyay, bixiyayaasha iyo kharash kasta oo la ansixiyay." /></Card>}
        </View>

        {/* ---------------- take part ---------------- */}
        <View style={{ gap: 12 }}>
          <SectionHead eyebrow="Ka qayb qaado" title="Wax ku tar maanta" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            <Way icon="heart" cat="Kale" title="Bixi deeq" sub="Taageer olole" onPress={() => router.push('/ololeyaasha')} />
            <Way icon="hand" cat="Caafimaad" title="Codso caawimaad" sub="Adiga ama qof kale" onPress={() => router.push('/caawimaad')} />
            <Way icon="people" cat="Hoy" title="Mutadawac" sub="Waqtigaaga" onPress={() => router.push('/mutadawac')} />
            <Way icon="calc" cat="Cunto" title="Zakada" sub="Xisaabi 2.5%" onPress={() => router.push('/zakat')} />
          </View>
        </View>

        {/* ---------------- latest gifts ---------------- */}
        {data?.gifts.length ? (
          <View style={{ gap: 12 }}>
            <SectionHead eyebrow="Hadda" title="Tabarucyadii ugu dambeeyay" />
            <Card pad={14}>
              {data.gifts.map((g, i) => <GiftRow key={g.id} g={g} sub={titles[g.campaign_id]} first={i === 0} />)}
            </Card>
          </View>
        ) : null}

        {/* ---------------- community ---------------- */}
        <View style={{ gap: 12 }}>
          <SectionHead eyebrow="Bulshada" title="Waxa ka socda bulshada" action="Fur" onAction={() => router.push('/bulshada')} />
          <Tactile onPress={() => router.push('/bulshada')} color={t.surface} edge={t.line} border={t.line} radius={Radius.xl} label="Bulshada">
            <View style={{ aspectRatio: 16 / 9 }}>
              <Image source={require('@/assets/images/photos/geel-juba.webp')} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={200} />
            </View>
            <View style={{ padding: Space.lg, gap: 4 }}>
              <Txt v="h3">Warka, guulaha iyo erayada taageerada</Txt>
              <Caption>Geel biyo cabbaya, Yontoy, Jubbada Hoose. Sawir: UN Photo (PD).</Caption>
            </View>
          </Tactile>
        </View>

        {/* ---------------- news ---------------- */}
        {data?.updates.length ? (
          <View style={{ gap: 12 }}>
            <SectionHead eyebrow="Warka" title="Horumarka ololayaasha" />
            {data.updates.map((u) => (
              <Card key={u.id} onPress={() => router.push({ pathname: '/olole/[slug]', params: { slug: u.campaign_slug } })}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: u.kind === 'dhammays' ? t.priSoft : t.surface2 }}>
                    <Text style={{ fontFamily: Fonts.heavy, fontSize: 12, color: u.kind === 'dhammays' ? t.pri2 : t.ink2 }}>{u.kind === 'dhammays' ? 'La dhammeeyay' : 'War'}</Text>
                  </View>
                  <Txt v="small">{soDate(u.happened_on || u.created_at)}</Txt>
                </View>
                <Txt v="h3">{u.title}</Txt>
                <Txt v="small" numberOfLines={2} style={{ marginTop: 3 }}>{u.campaign_title}</Txt>
              </Card>
            ))}
          </View>
        ) : null}

        <Txt v="small" center>Tirooyinka waxaa si toos ah looga keenay diiwaanka Fiqi Group.</Txt>
      </View>
    </Screen>
  );
}

function Figure({ label, value, sub, bg, fg }: { label: string; value: number; sub: string; bg: string; fg: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: bg, borderRadius: Radius.lg, padding: 12, gap: 2 }}>
      <Text style={{ fontFamily: Fonts.heavy, fontSize: 12.5, color: fg }}>{label}</Text>
      <CountUp value={value} style={{ fontFamily: Fonts.black, fontSize: 21, color: '#10231A', fontVariant: ['tabular-nums'] }} />
      <Text numberOfLines={1} style={{ fontFamily: Fonts.bold, fontSize: 11.5, color: fg }}>{sub}</Text>
    </View>
  );
}

function Way({ icon, cat, title, sub, onPress }: { icon: IconName; cat: string; title: string; sub: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Tactile onPress={onPress} color={t.surface} edge={t.line} border={t.line} radius={Radius.lg} label={title} style={{ width: '48%', flexGrow: 1 }}>
      <View style={{ padding: 14, gap: 12, minHeight: 124 }}>
        <IconTile icon={icon} cat={cat} size={44} />
        <View>
          <Txt v="h3">{title}</Txt>
          <Txt v="small">{sub}</Txt>
        </View>
      </View>
    </Tactile>
  );
}
