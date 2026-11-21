/**
 * First launch — four full-bleed pages driven by one swipe:
 *   1  Brand        acacia at dusk, the mark, the name
 *   2  Heritage     camel caravan — community, culture, peace
 *   3  Trust        Tooxin from above — three accountability promises
 *   4  You          "what brings you here?" — choices that shape the app
 *
 * Motion is tied to the finger, not timers: photos counter-move (parallax),
 * text rises and fades with its page, the story bar fills as you swipe.
 * Haptics mark each page. Reduced-motion users get the same pages, still.
 */
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Extrapolation, FadeInDown, interpolate, type SharedValue, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, ZoomIn,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { setPref } from '@/lib/prefs';
import { Icon, type IconName } from '@/ui/icon';
import { Button, tap } from '@/ui/kit';

/** h: how much of the screen height the photo fills (landscape photos sit higher so the subject clears the text); pos: the focal point. */
type Page = { img: number; tint: readonly [string, string]; eyebrow: string; title: string; text: string; credit: string; h?: number; pos?: 'left' | 'center' | 'right' };
const PAGES: Page[] = [
  { img: require('@/assets/images/photos/acacia-dusk.webp'), tint: ['rgba(234,88,12,0.35)', 'rgba(3,20,14,0)'], eyebrow: 'Ku soo dhawoow',
    title: 'Fiqi Group', text: 'Garasho Dhaqan iyo Guri Nabaddeed — bulsho ku dhisan wadatashi, kalsooni iyo wax-wada-qabsi.', credit: 'Geed qudhac ah, qorrax-dhac · Tanzania · John Storr, PD' },
  { img: require('@/assets/images/photos/geel-juba.webp'), tint: ['rgba(14,165,233,0.30)', 'rgba(3,20,14,0)'], eyebrow: 'Dhaqan iyo nabad',
    title: 'Bulsho isku duuban', text: 'Odayaal, culimo iyo dhallinyaro — waxaan wada dhisnaa nabad, waxaanna wada daryeelnaa kuwa u baahan.', credit: 'Geel biyo cabbaya, Yontoy, Jubbada Hoose · UN Photo, PD', h: 0.66 },
  { img: require('@/assets/images/photos/tooxin-xeeb.webp'), tint: ['rgba(18,183,106,0.35)', 'rgba(3,20,14,0)'], eyebrow: 'Hufnaan',
    title: 'Lacag kasta waa la xisaabtamaa', text: 'Cid walba way arki kartaa waxa la helay iyo halka ay tagtay.', credit: 'Tooxin, Bari, Puntland · Abdirahman Shire, PD', h: 0.6 },
  { img: require('@/assets/images/photos/haweeney.webp'), tint: ['rgba(245,165,36,0.35)', 'rgba(3,20,14,0)'], eyebrow: 'Adiga',
    title: 'Maxaa ku keenay?', text: 'Dooro inta ku habboon — app-ka ayaa sidaas kuu habaynaya.', credit: 'Sawir tusaale ah · Muqdisho 2013 · AMISOM, CC0', h: 0.62, pos: 'right' },
];
const PROMISES: [IconName, string, string][] = [
  ['receipt', 'Rasiid tabaruc kasta', 'Waad hubin kartaa in lacagtaadu timid'],
  ['checkCircle', 'Labo qof ayaa ansixiya', 'Kharash kasta — qof aan diiwaan gelin'],
  ['shield', 'Zakadu waa gooni', 'Sanduuq u gaar ah, siddeedda qaybood'],
];
const WANTS: { key: string; icon: IconName; label: string; sub: string; g: readonly [string, string] }[] = [
  { key: 'deeq', icon: 'heart', label: 'Bixi deeq', sub: 'Taageer olole', g: ['#12B76A', '#05603F'] },
  { key: 'caawimaad', icon: 'hand', label: 'Codso caawimaad', sub: 'Adiga ama qof kale', g: ['#FF6B5B', '#C2252F'] },
  { key: 'mutadawac', icon: 'people', label: 'Noqo mutadawac', sub: 'Waqtigaaga', g: ['#8B5CF6', '#5B21B6'] },
  { key: 'war', icon: 'bell', label: 'La soco warka', sub: 'Horumarka', g: ['#FFB547', '#E07800'] },
];

export default function Welcome() {
  const { width, height } = useWindowDimensions();
  const ins = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const ref = useRef<React.ComponentRef<typeof Animated.ScrollView>>(null);
  const x = useSharedValue(0);
  const [i, setI] = useState(0);
  const [wants, setWants] = useState<string[]>([]);
  const onScroll = useAnimatedScrollHandler((e) => { x.set(e.contentOffset.x); });
  const last = PAGES.length - 1;

  const goTo = (n: number) => { ref.current?.scrollTo({ x: n * width, animated: true }); if (Platform.OS === 'web') { tap(); setI(n); } };
  const settle = (off: number) => { const n = Math.round(off / width); if (n !== i) { tap(); setI(n); } };
  const finish = (skip = false) => {
    tap('success');
    setPref('onboarded', true);
    if (!skip) setPref('interests', wants);
    router.replace('/');
    if (!skip && wants.length === 1 && wants[0] === 'caawimaad') setTimeout(() => router.push('/caawimaad'), 350);
    else if (!skip && wants.length === 1 && wants[0] === 'mutadawac') setTimeout(() => router.push('/mutadawac'), 350);
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#03140E' }}>
      <Animated.ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} bounces={false}
        onScroll={onScroll} scrollEventThrottle={16} onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.x)}>
        {PAGES.map((p, k) => (
          <PageView key={p.title} p={p} k={k} x={x} width={width} height={height} reduce={reduce} bottom={ins.bottom}
            lead={k === 0 ? (
              <Animated.View entering={ZoomIn.delay(150).springify().damping(14)} style={{ width: 76, height: 76, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.96)', alignItems: 'center', justifyContent: 'center', marginBottom: 6,
                shadowColor: '#F97316', shadowOpacity: 0.7, shadowRadius: 28, shadowOffset: { width: 0, height: 0 }, elevation: 10 }}>
                <Image source={require('@/assets/images/mark.png')} style={{ width: 60, height: 60 }} contentFit="contain" />
              </Animated.View>
            ) : null}>
            {k === 2 ? <Promises active={i === 2} /> : null}
            {k === 3 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
                {WANTS.map((w) => {
                  const on = wants.includes(w.key);
                  return (
                    <Pressable key={w.key} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={w.label}
                      onPress={() => { tap(); setWants((l) => (on ? l.filter((v) => v !== w.key) : [...l, w.key])); }}
                      style={({ pressed }) => ({ width: '48%', flexGrow: 1, borderRadius: 22, overflow: 'hidden', transform: [{ scale: pressed ? 0.97 : 1 }],
                        borderWidth: 2, borderColor: on ? '#FFFFFF' : 'rgba(255,255,255,0.16)' })}>
                      {on ? <LinearGradient colors={w.g} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', inset: 0 }} />
                        : <View style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(255,255,255,0.1)' }} />}
                      <View style={{ padding: 14, gap: 10, minHeight: 108 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <LinearGradient colors={w.g} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 1 : 0, borderColor: 'rgba(255,255,255,0.4)' }}>
                            <Icon name={w.icon} size={19} color="#fff" width={2} />
                          </LinearGradient>
                          <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#fff', backgroundColor: on ? '#fff' : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                            {on ? <Icon name="check" size={13} color={w.g[1]} width={3} /> : null}
                          </View>
                        </View>
                        <View>
                          <Text style={{ color: '#fff', fontSize: 15.5, fontWeight: '800' }}>{w.label}</Text>
                          <Text style={{ color: 'rgba(255,255,255,0.78)', fontSize: 12.5 }}>{w.sub}</Text>
                        </View>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </PageView>
        ))}
      </Animated.ScrollView>

      {/* story bar + brand + skip */}
      <View pointerEvents="box-none" style={{ position: 'absolute', top: ins.top + 10, left: 20, right: 20, gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {PAGES.map((p, k) => <Segment key={p.title} k={k} x={x} width={width} />)}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 26, height: 26, borderRadius: 8, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
              <Image source={require('@/assets/images/mark.png')} style={{ width: 21, height: 21 }} contentFit="contain" />
            </View>
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 14 }}>Fiqi Group</Text>
          </View>
          {i < last ? (
            <Pressable onPress={() => finish(true)} hitSlop={12} accessibilityRole="button"
              style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.16)' }}>
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13.5 }}>Ka bood</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* actions */}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 22, right: 22, bottom: ins.bottom + 22, gap: 12, maxWidth: 560, alignSelf: 'center', width: '90%' }}>
        <Button title={i < last ? 'Sii wad' : wants.length ? 'Bilow' : 'Bilow — waan eegayaa'} kind="gold" icon={i < last ? 'arrow' : 'check'} haptic="medium"
          onPress={() => (i < last ? goTo(i + 1) : finish())} />
        {i === last ? (
          <Animated.View entering={FadeInDown}>
            <Pressable onPress={() => { setPref('onboarded', true); router.replace('/soo-gal'); }} style={{ alignSelf: 'center', padding: 6 }} accessibilityRole="button">
              <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 14 }}>Akoon ma leedahay? <Text style={{ color: '#FFC14D', fontWeight: '800' }}>Soo gal</Text></Text>
            </Pressable>
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

function PageView({ p, k, x, width, height, reduce, bottom, lead, children }: {
  p: Page; k: number; x: SharedValue<number>; width: number; height: number; reduce: boolean; bottom: number; lead?: React.ReactNode; children?: React.ReactNode;
}) {
  const range = [(k - 1) * width, k * width, (k + 1) * width];
  const photo = useAnimatedStyle(() => (reduce ? {} : {
    transform: [
      { translateX: interpolate(x.get(), range, [-width * 0.42, 0, width * 0.42], Extrapolation.CLAMP) },
      { scale: interpolate(x.get(), range, [1.25, 1.08, 1.25], Extrapolation.CLAMP) },
    ],
  }));
  const copy = useAnimatedStyle(() => ({
    opacity: interpolate(x.get(), range, [0, 1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: reduce ? 0 : interpolate(x.get(), range, [40, 0, 40], Extrapolation.CLAMP) }],
  }));
  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, height: height * (p.h ?? 1) }, photo]}>
        <Image source={p.img} style={{ width: '100%', height: '100%' }} contentFit="cover" contentPosition={p.pos ?? 'center'} transition={200} />
      </Animated.View>
      <LinearGradient colors={p.tint} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: height * 0.45 }} />
      {/* the shade starts just above where the photo ends, so the subject stays bright */}
      <LinearGradient colors={['rgba(3,20,14,0)', 'rgba(3,20,14,0.45)', 'rgba(3,20,14,0.92)', '#03140E']}
        locations={(p.h ?? 1) < 1 ? [Math.max(0.2, (p.h ?? 1) - 0.22), (p.h ?? 1) - 0.08, p.h ?? 1, 1] : [0.3, 0.52, 0.72, 1]} style={{ position: 'absolute', inset: 0 }} />
      <Animated.View style={[{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: 24, paddingBottom: bottom + (k === 3 ? 140 : 110), gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' }, copy]}>
        {lead}
        <Text style={{ color: '#FFC14D', fontSize: 12, fontWeight: '800', letterSpacing: 1.8, textTransform: 'uppercase' }}>{p.eyebrow}</Text>
        <Text style={{ color: '#fff', fontFamily: 'Spectral_600SemiBold', fontSize: k === 0 ? 46 : 36, lineHeight: k === 0 ? 50 : 41, letterSpacing: -0.8 }}>{p.title}</Text>
        <Text style={{ color: 'rgba(255,255,255,0.88)', fontSize: 16, lineHeight: 24 }}>{p.text}</Text>
        {children}
        <Text style={{ color: 'rgba(255,255,255,0.45)', fontSize: 10.5, marginTop: 2 }}>{p.credit}</Text>
      </Animated.View>
    </View>
  );
}

function Segment({ k, x, width }: { k: number; x: SharedValue<number>; width: number }) {
  const fill = useAnimatedStyle(() => ({ width: `${interpolate(x.get(), [(k - 1) * width, k * width], [0, 100], Extrapolation.CLAMP)}%` }));
  return (
    <View style={{ flex: 1, height: 3.5, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.28)', overflow: 'hidden' }}>
      <Animated.View style={[{ height: '100%', backgroundColor: '#FFFFFF', borderRadius: 2 }, fill]} />
    </View>
  );
}

function Promises({ active }: { active: boolean }) {
  return (
    <View style={{ borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', marginTop: 4 }}>
      <View style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(255,255,255,0.1)' }} />
      {PROMISES.map(([ic, title, sub], n) => (
        <Animated.View key={title} entering={active ? FadeInDown.delay(120 + n * 140).springify() : undefined}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderTopWidth: n ? 1 : 0, borderTopColor: 'rgba(255,255,255,0.12)' }}>
          <LinearGradient colors={['#12B76A', '#05603F']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={ic} size={19} color="#fff" width={2} />
          </LinearGradient>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>{title}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.74)', fontSize: 12.5 }}>{sub}</Text>
          </View>
          <Icon name="check" size={18} color="#3DDC97" width={2.6} />
        </Animated.View>
      ))}
    </View>
  );
}
