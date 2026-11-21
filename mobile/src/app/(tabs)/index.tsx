/**
 * Hoyga — the front door (2026 refresh). A photographic hero lit by a
 * saturated aurora, an honest headline (totals, or what you can count on
 * before the first gift), colour-coded categories, campaigns, the live
 * stream of gifts, and a bento grid of the ways to take part.
 */
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeInRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CampaignCard, CountUp, GiftRow, LiveDot } from '@/components/campaign';
import { catColor, Gradients, Radius, Space } from '@/constants/theme';
import { getCampaigns, getRecentGifts, getUpdates, useLoad } from '@/lib/api';
import { ago, soDate } from '@/lib/format';
import { can, useSession } from '@/lib/session';
import { Aurora } from '@/ui/aurora';
import { Icon, type IconName } from '@/ui/icon';
import { Card, Empty, Notice, Screen, SectionHead, Skeleton, tap, Txt, useTheme } from '@/ui/kit';

const CATS: [string, IconName][] = [['Biyo', 'water'], ['Caafimaad', 'heart'], ['Cunto', 'inbox'], ['Hoy', 'home'], ['Waxbarasho', 'report'], ['Nabad', 'shield']];

export default function Home() {
  const t = useTheme();
  const ins = useSafeAreaInsets();
  const { profile } = useSession();
  const { data, loading, refreshing, refresh, error } = useLoad(async () => {
    const [camps, gifts, updates] = await Promise.all([getCampaigns(), getRecentGifts(6), getUpdates(4)]);
    return { camps, gifts, updates };
  });
  const camps = data?.camps || [];
  const raised = camps.reduce((s, c) => s + Number(c.total_raised || 0), 0);
  const spent = camps.reduce((s, c) => s + Number(c.total_spent || 0), 0);
  const gifts = camps.reduce((s, c) => s + Number(c.contributor_count || 0), 0);
  const open = [...camps].sort((a, b) => (a.status === 'furan' ? 0 : 1) - (b.status === 'furan' ? 0 : 1) || Number(b.total_raised) - Number(a.total_raised)).slice(0, 6);
  const titles = Object.fromEntries(camps.map((c) => [c.campaign_id, c.title]));
  const who = can.staff(profile) ? 'Goobta shaqada' : profile ? `Asc, ${profile.full_name.split(' ')[0]}` : 'Soo gal';

  return (
    <Screen refreshing={refreshing} onRefresh={refresh} pad={false}>
      {/* ---------------- hero ---------------- */}
      <View style={{ height: 520 + ins.top, borderBottomLeftRadius: 34, borderBottomRightRadius: 34, overflow: 'hidden' }}>
        <Image source={require('@/assets/images/photos/hero.webp')} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} contentFit="cover" />
        <LinearGradient colors={['rgba(3,20,14,0.55)', 'rgba(3,20,14,0.15)', 'rgba(3,20,14,0.0)']} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 200 }} />
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 330 }}>
          <Aurora preset="emerald" style={{ opacity: 0.96 }} />
        </View>
        <LinearGradient colors={['rgba(4,40,28,0)', 'rgba(4,40,28,0.85)']} locations={[0.35, 0.62]} style={{ position: 'absolute', inset: 0 }} />

        <View style={{ paddingTop: ins.top + 14, paddingHorizontal: Space.xl, flex: 1, justifyContent: 'space-between', paddingBottom: Space.xxl }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
              <Image source={require('@/assets/images/mark.png')} style={{ width: 34, height: 34 }} contentFit="contain" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#fff', fontSize: 17, fontWeight: '800' }}>Fiqi Group</Text>
              <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.75)', fontSize: 12 }}>Garasho Dhaqan iyo Guri Nabaddeed</Text>
            </View>
            <Pressable onPress={() => { tap(); router.push(can.staff(profile) ? '/maamul' : profile ? '/aniga' : '/soo-gal'); }} accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.24)' }}>
              <Icon name={can.staff(profile) ? 'grid' : 'user'} size={15} color="#fff" />
              <Text style={{ color: '#fff', fontSize: 13, fontWeight: '700' }}>{who}</Text>
            </Pressable>
          </View>

          <Animated.View entering={FadeInDown.duration(650)} style={{ gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(255,193,77,0.18)', borderWidth: 1, borderColor: 'rgba(255,193,77,0.45)' }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFC14D' }} />
              <Text style={{ color: '#FFD27A', fontSize: 11.5, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' }}>Lacag kasta waa la xisaabtamaa</Text>
            </View>
            <Text style={{ color: '#fff', fontFamily: 'Spectral_600SemiBold', fontSize: 38, lineHeight: 42, letterSpacing: -0.8 }}>Nabad, dhaqan iyo{'\n'}horumar bulsho.</Text>

            <View style={{ flexDirection: 'row', gap: 10, backgroundColor: 'rgba(255,255,255,0.12)', borderColor: 'rgba(255,255,255,0.22)', borderWidth: 1, borderRadius: Radius.lg, padding: 14 }}>
              {loading ? <Skeleton h={44} /> : !raised ? (
                <View style={{ flex: 1, gap: 9 }}>
                  {([['receipt', 'Rasiid tabaruc kasta'], ['checkCircle', 'Kharash kasta labo qof ayaa ansixiya'], ['shield', 'Zakadu waa sanduuq gooni ah']] as const).map(([ic, l]) => (
                    <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <View style={{ width: 26, height: 26, borderRadius: 9, backgroundColor: 'rgba(255,193,77,0.2)', alignItems: 'center', justifyContent: 'center' }}>
                        <Icon name={ic} size={15} color="#FFC14D" />
                      </View>
                      <Text style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>{l}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <>
                  <HeroStat label="La helay" value={raised} sub={`${gifts} tabaruc`} />
                  <View style={{ width: 1, backgroundColor: 'rgba(255,255,255,0.2)' }} />
                  <HeroStat label="La bixiyay" value={spent} sub="la ansixiyay" />
                  <View style={{ width: 1, backgroundColor: 'rgba(255,255,255,0.2)' }} />
                  <HeroStat label="Haraaga" value={raised - spent} sub={`${camps.length} olole`} />
                </>
              )}
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <HeroBtn label="Deeq bixi" icon="heart" gold onPress={() => router.push('/ololeyaasha')} />
              <HeroBtn label="Caawimaad" icon="hand" onPress={() => router.push('/caawimaad')} />
            </View>
          </Animated.View>
        </View>
      </View>

      <View style={{ paddingHorizontal: Space.xl, gap: Space.xxl, paddingTop: Space.xl }}>
        {error ? <Notice tone="warn" text={`${error} Hoos u jiid si aad mar kale isugu daydo.`} /> : null}

        {/* ---------------- categories ---------------- */}
        <View style={{ gap: 12 }}>
          <Txt v="eyebrow">Qaybaha</Txt>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingRight: Space.xl }} style={{ marginRight: -Space.xl }}>
            {CATS.map(([name, icon], i) => {
              const cc = catColor(name);
              return (
                <Animated.View key={name} entering={FadeInRight.delay(i * 50)}>
                  <Pressable onPress={() => { tap(); router.push({ pathname: '/ololeyaasha', params: { qayb: name } }); }} accessibilityRole="button" accessibilityLabel={name}
                    style={({ pressed }) => ({ alignItems: 'center', gap: 7, width: 66, transform: [{ scale: pressed ? 0.94 : 1 }] })}>
                    <LinearGradient colors={cc.g} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                      style={{ width: 60, height: 60, borderRadius: 21, alignItems: 'center', justifyContent: 'center', shadowColor: cc.c, shadowOpacity: 0.45, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 5 }}>
                      <Icon name={icon} size={25} color="#fff" width={2} />
                    </LinearGradient>
                    <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: t.ink2 }}>{name}</Text>
                  </Pressable>
                </Animated.View>
              );
            })}
          </ScrollView>
        </View>

        {/* ---------------- campaigns ---------------- */}
        <View style={{ gap: Space.lg }}>
          <SectionHead eyebrow="Ololeyaasha" title="Mashaariicda hadda" action="Dhammaan" onAction={() => router.push('/ololeyaasha')} />
          {loading ? <Skeleton h={270} r={24} /> : open.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={312} decelerationRate="fast"
              contentContainerStyle={{ gap: 12, paddingRight: Space.xl, paddingBottom: 8 }} style={{ marginRight: -Space.xl }}>
              {open.map((c, i) => (
                <Animated.View key={c.campaign_id} entering={FadeInDown.delay(i * 70).duration(450)}>
                  <CampaignCard c={c} wide />
                </Animated.View>
              ))}
            </ScrollView>
          ) : <Card><Empty icon="flag" title="Ololaha ugu horreeya ayaa dhawaan furmaya" text="Olole kasta wuxuu muujinayaa inta la ururiyay, bixiyayaasha iyo kharash kasta oo la ansixiyay." /></Card>}
        </View>

        {/* ---------------- bento: take part ---------------- */}
        <View style={{ gap: Space.lg }}>
          <SectionHead eyebrow="Ka qayb qaado" title="Wax ku tar maanta" />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Tile big g={Gradients.emerald} icon="heart" title="Bixi deeq" text="Olole dooro — lacagtaada meesha ay tagto ayaad arkaysaa." onPress={() => router.push('/ololeyaasha')} />
            <View style={{ flex: 1, gap: 12 }}>
              <Tile g={Gradients.coral} icon="hand" title="Codso" text="Caawimaad" onPress={() => router.push('/caawimaad')} />
              <Tile g={Gradients.violet} icon="people" title="Mutadawac" text="Waqtigaaga" onPress={() => router.push('/mutadawac')} />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Tile g={Gradients.saffron} dark icon="calc" title="Xisaabi zakada" text="2.5% · nisaabka" onPress={() => router.push('/zakat')} wide />
            <Tile g={Gradients.sky} icon="chat" title="Nala hadal" text="Wada-hadal" onPress={() => router.push('/wadahadal')} wide />
          </View>
        </View>

        {/* ---------------- live gifts ---------------- */}
        {data?.gifts.length ? (
          <Card elevated>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              <LiveDot />
              <Txt v="h3">Tabarucyadii ugu dambeeyay</Txt>
            </View>
            {data.gifts.map((g, i) => (
              <Animated.View key={g.id} entering={FadeInDown.delay(i * 60)} style={i ? { borderTopWidth: 1, borderTopColor: t.line } : null}>
                <GiftRow g={g} sub={titles[g.campaign_id]} />
              </Animated.View>
            ))}
          </Card>
        ) : null}

        {/* ---------------- story: heritage ---------------- */}
        <Pressable onPress={() => { tap(); router.push('/bulshada'); }} accessibilityRole="button" style={{ borderRadius: Radius.xl, overflow: 'hidden', height: 230 }}>
          <Image source={require('@/assets/images/photos/geel-juba.webp')} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} contentFit="cover" />
          <LinearGradient colors={['rgba(3,20,14,0)', 'rgba(3,20,14,0.88)']} locations={[0.3, 1]} style={{ position: 'absolute', inset: 0 }} />
          <View style={{ flex: 1, justifyContent: 'flex-end', padding: 18, gap: 4 }}>
            <Text style={{ color: '#FFC14D', fontSize: 11.5, fontWeight: '800', letterSpacing: 1.3, textTransform: 'uppercase' }}>Bulshada</Text>
            <Text style={{ color: '#fff', fontFamily: 'Spectral_600SemiBold', fontSize: 24 }}>Waxa ka socda bulshada</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 13.5 }}>Warka mashaariicda, guulaha iyo erayada taageerada</Text>
              <Icon name="arrow" size={15} color="#FFC14D" width={2} />
            </View>
            <Text style={{ color: 'rgba(255,255,255,0.45)', fontSize: 10, marginTop: 4 }}>Yontoy, Jubbada Hoose · UN Photo, PD</Text>
          </View>
        </Pressable>

        {/* ---------------- news ---------------- */}
        {data?.updates.length ? (
          <View style={{ gap: Space.lg }}>
            <SectionHead eyebrow="Warka" title="Horumarka ololayaasha" />
            {data.updates.map((u) => (
              <Card key={u.id} onPress={() => router.push({ pathname: '/olole/[slug]', params: { slug: u.campaign_slug } })}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                  <Txt v="eyebrow" color={u.kind === 'dhammays' ? t.ok : t.pri}>{u.kind === 'dhammays' ? 'La dhammeeyay' : 'War'}</Txt>
                  <Txt v="small">{soDate(u.happened_on || u.created_at)}</Txt>
                </View>
                <Txt v="h3">{u.title}</Txt>
                <Txt v="small" numberOfLines={2} style={{ marginTop: 4 }}>{u.campaign_title}{u.body ? ` — ${u.body}` : ''}</Txt>
              </Card>
            ))}
          </View>
        ) : null}

        <Txt v="small" center>Xogta waxaa si toos ah looga keenay diiwaanka · {data ? ago(new Date().toISOString()) : ''}</Txt>
      </View>
    </Screen>
  );
}

function HeroStat({ label, value, sub }: { label: string; value: number; sub: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 11.5, fontWeight: '700' }}>{label}</Text>
      <CountUp value={value} style={{ color: '#fff', fontSize: 19, fontWeight: '800', fontVariant: ['tabular-nums'] }} />
      <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.62)', fontSize: 11 }}>{sub}</Text>
    </View>
  );
}

function HeroBtn({ label, icon, gold, onPress }: { label: string; icon: IconName; gold?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={() => { tap('medium'); onPress(); }} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => ({ flex: 1, minHeight: 54, borderRadius: Radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9,
        backgroundColor: gold ? '#FFC14D' : 'rgba(255,255,255,0.96)', transform: [{ scale: pressed ? 0.97 : 1 }],
        shadowColor: gold ? '#F5A524' : '#000', shadowOpacity: gold ? 0.55 : 0.15, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6 })}>
      <Icon name={icon} size={18} color="#0B1F17" width={2} />
      <Text style={{ fontSize: 16, fontWeight: '800', color: '#0B1F17' }}>{label}</Text>
    </Pressable>
  );
}

function Tile({ g, icon, title, text, onPress, big, wide, dark }: {
  g: readonly string[]; icon: IconName; title: string; text: string; onPress: () => void; big?: boolean; wide?: boolean; dark?: boolean;
}) {
  const fg = dark ? '#1C1203' : '#fff';
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => ({ flex: 1, minHeight: big ? 232 : wide ? 96 : 110, borderRadius: Radius.lg, overflow: 'hidden', transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <LinearGradient colors={g as unknown as [string, string, ...string[]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', inset: 0 }} />
      <View style={{ position: 'absolute', right: -24, top: -24, width: 110, height: 110, borderRadius: 55, backgroundColor: 'rgba(255,255,255,0.14)' }} />
      <View style={{ flex: 1, padding: 16, justifyContent: 'space-between', gap: 10 }}>
        <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: dark ? 'rgba(28,18,3,0.12)' : 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={20} color={fg} width={2} />
        </View>
        <View>
          <Text style={{ color: fg, fontSize: big ? 22 : 16, fontWeight: '800', fontFamily: big ? 'Spectral_600SemiBold' : undefined }}>{title}</Text>
          <Text style={{ color: dark ? 'rgba(28,18,3,0.75)' : 'rgba(255,255,255,0.85)', fontSize: 12.5, lineHeight: 17, marginTop: 2 }}>{text}</Text>
        </View>
      </View>
    </Pressable>
  );
}
