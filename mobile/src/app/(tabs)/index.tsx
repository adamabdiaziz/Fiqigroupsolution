/**
 * Hoyga — the front door. One honest headline figure (what came in, what
 * went out, what is left), the campaigns that need help now, the live
 * stream of gifts, and the three ways to take part.
 */
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CampaignCard, CountUp, GiftRow, LiveDot } from '@/components/campaign';
import { Radius, Space } from '@/constants/theme';
import { getCampaigns, getRecentGifts, getUpdates, useLoad } from '@/lib/api';
import { ago, soDate } from '@/lib/format';
import { Icon, type IconName } from '@/ui/icon';
import { can, useSession } from '@/lib/session';
import { Button, Card, Empty, Notice, Screen, SectionHead, Skeleton, tap, Txt, useTheme } from '@/ui/kit';

export default function Home() {
  const t = useTheme();
  const { profile } = useSession();
  const ins = useSafeAreaInsets();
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

  return (
    <Screen refreshing={refreshing} onRefresh={refresh} pad={false}>
      {/* ---------- hero ---------- */}
      <View style={{ height: 470 + ins.top }}>
        <Image source={require('@/assets/images/photos/hero.webp')} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} contentFit="cover" />
        <LinearGradient colors={['rgba(10,26,20,0.55)', 'rgba(10,26,20,0.35)', 'rgba(10,26,20,0.92)']} locations={[0, 0.4, 1]} style={{ position: 'absolute', inset: 0 }} />
        <View style={{ paddingTop: ins.top + 14, paddingHorizontal: Space.xl, flex: 1, justifyContent: 'space-between', paddingBottom: Space.xxl }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
              <Image source={require('@/assets/images/mark.png')} style={{ width: 32, height: 32 }} contentFit="contain" />
            </View>
            <View>
              <Text style={{ color: '#fff', fontSize: 17, fontWeight: '800' }}>Fiqi Group</Text>
              <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 12 }}>Garasho Dhaqan iyo Guri Nabaddeed</Text>
            </View>
            <View style={{ flex: 1 }} />
            <Pressable onPress={() => { tap(); router.push(can.staff(profile) ? '/maamul' : profile ? '/aniga' : '/soo-gal'); }} accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' }}>
              <Icon name={can.staff(profile) ? 'grid' : 'user'} size={15} color="#fff" />
              <Text style={{ color: '#fff', fontSize: 13, fontWeight: '700' }}>{can.staff(profile) ? 'Goobta shaqada' : profile ? `Asc, ${profile.full_name.split(' ')[0]}` : 'Soo gal'}</Text>
            </Pressable>
          </View>
          <Animated.View entering={FadeInDown.duration(600)} style={{ gap: 14 }}>
            <Text style={{ color: '#E8C987', fontSize: 11.5, fontWeight: '800', letterSpacing: 1.6, textTransform: 'uppercase' }}>Lacag kasta waa la xisaabtamaa</Text>
            <Text style={{ color: '#fff', fontFamily: 'Spectral_600SemiBold', fontSize: 34, lineHeight: 39, letterSpacing: -0.6 }}>Nabad, dhaqan iyo{'\n'}horumar bulsho.</Text>
            <View style={{ flexDirection: 'row', gap: 10, backgroundColor: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderRadius: Radius.lg, padding: 14 }}>
              {loading ? <Skeleton h={40} /> : !raised ? (
                // Before the first gift: what a donor can count on, not a row of zeros.
                <View style={{ flex: 1, gap: 10 }}>
                  {([['receipt', 'Rasiid tabaruc kasta'], ['checkCircle', 'Kharash kasta labo qof ayaa ansixiya'], ['shield', 'Zakadu waa sanduuq gooni ah']] as const).map(([ic, l]) => (
                    <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Icon name={ic} size={17} color="#E8C987" />
                      <Text style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>{l}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <>
                  <HeroStat label="La helay" value={raised} sub={`${gifts} tabaruc`} />
                  <View style={{ width: 1, backgroundColor: 'rgba(255,255,255,0.18)' }} />
                  <HeroStat label="La bixiyay" value={spent} sub="la ansixiyay" />
                  <View style={{ width: 1, backgroundColor: 'rgba(255,255,255,0.18)' }} />
                  <HeroStat label="Haraaga" value={raised - spent} sub={`${camps.length} olole`} />
                </>
              )}
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Deeq bixi" kind="gold" icon="heart" style={{ flex: 1 }} onPress={() => router.push('/ololeyaasha')} />
              <Button title="Caawimaad" kind="secondary" icon="hand" style={{ flex: 1 }} onPress={() => router.push('/caawimaad')} />
            </View>
          </Animated.View>
        </View>
      </View>

      <View style={{ paddingHorizontal: Space.xl, gap: Space.xxl }}>
        {error ? <Notice tone="warn" text={`${error} Hoos u jiid si aad mar kale isugu daydo.`} /> : null}

        {/* ---------- campaigns ---------- */}
        <View style={{ gap: Space.lg }}>
          <SectionHead eyebrow="Ololeyaasha" title="Mashaariicda hadda" action="Dhammaan" onAction={() => router.push('/ololeyaasha')} />
          {loading ? <Skeleton h={250} r={20} /> : open.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={312} decelerationRate="fast"
              contentContainerStyle={{ gap: 12, paddingRight: Space.xl }} style={{ marginRight: -Space.xl }}>
              {open.map((c, i) => (
                <Animated.View key={c.campaign_id} entering={FadeInDown.delay(i * 70).duration(450)}>
                  <CampaignCard c={c} wide />
                </Animated.View>
              ))}
            </ScrollView>
          ) : <Card><Empty icon="flag" title="Ololaha ugu horreeya ayaa dhawaan furmaya" text="Olole kasta wuxuu muujinayaa inta la ururiyay, bixiyayaasha iyo kharash kasta oo la ansixiyay." /></Card>}
        </View>

        {/* ---------- live gifts ---------- */}
        {data?.gifts.length ? (
          <Card>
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

        {/* ---------- help ---------- */}
        <Card pad={0} elevated onPress={() => router.push('/caawimaad')} style={{ overflow: 'hidden' }}>
          <Image source={require('@/assets/images/photos/kaalmo-caafimaad.webp')} style={{ width: '100%', height: 180 }} contentFit="cover" />
          <View style={{ padding: Space.lg, gap: 8 }}>
            <Txt v="eyebrow">Adeegga bulshada</Txt>
            <Txt v="h2">Ma u baahan tahay caawimaad?</Txt>
            <Txt v="body">Caafimaad, aas, cunto, hoy, biyo ama khilaaf. Codso 3 daqiiqo gudahood, kuna soco go’aanka guddiga.</Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              {['Codso', 'La eego', 'Go’aan', 'Caawimaad'].map((s, i) => (
                <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 5, paddingLeft: 5, paddingRight: 11, borderRadius: Radius.pill, backgroundColor: t.surface3 }}>
                  <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: t.pri, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: t.onPri, fontSize: 11, fontWeight: '800' }}>{i + 1}</Text>
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: t.ink2 }}>{s}</Text>
                </View>
              ))}
            </View>
            <Txt v="small" style={{ marginTop: 4 }}>Sawir tusaale ah · Muqdisho 2013 · AMISOM, CC0</Txt>
          </View>
        </Card>

        {/* ---------- ways ---------- */}
        <View style={{ gap: Space.lg }}>
          <SectionHead eyebrow="Ka qayb qaado" title="Saddex siyood oo aad wax ku tarto" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Way icon="heart" title="Deeq" sub="Olole dooro" onPress={() => router.push('/ololeyaasha')} dark />
            <Way icon="hand" title="Mutadawac" sub="Waqtigaaga" onPress={() => router.push('/mutadawac')} />
            <Way icon="calc" title="Zakada" sub="Xisaabi" onPress={() => router.push('/zakat')} />
          </View>
        </View>

        {/* ---------- news ---------- */}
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
      <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 11.5, fontWeight: '700' }}>{label}</Text>
      <CountUp value={value} style={{ color: '#fff', fontSize: 19, fontWeight: '800', fontVariant: ['tabular-nums'] }} />
      <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.6)', fontSize: 11 }}>{sub}</Text>
    </View>
  );
}

function Way({ icon, title, sub, onPress, dark }: { icon: IconName; title: string; sub: string; onPress: () => void; dark?: boolean }) {
  const t = useTheme();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => ({ flex: 1, padding: 14, gap: 10, borderRadius: Radius.lg, borderWidth: 1, borderColor: dark ? 'transparent' : t.line,
        backgroundColor: dark ? t.priDeep : t.surface, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: dark ? 'rgba(255,255,255,0.12)' : t.priSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={20} color={dark ? '#E8C987' : t.pri} />
      </View>
      <View>
        <Text style={{ fontSize: 15, fontWeight: '800', color: dark ? '#fff' : t.ink }}>{title}</Text>
        <Text style={{ fontSize: 12, color: dark ? 'rgba(255,255,255,0.65)' : t.muted }}>{sub}</Text>
      </View>
    </Pressable>
  );
}

