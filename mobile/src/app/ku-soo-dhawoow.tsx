/**
 * First launch: four pages, read like the opening spread of a magazine.
 *   1  Who we are     acacia at dusk
 *   2  Community      camels at the river, Lower Juba
 *   3  Accountability Tooxin from above, three promises as a numbered list
 *   4  You            a checklist of what brought you here
 *
 * Each page is a photograph with its caption, a page number, a serif
 * statement and a sentence. The text fades with the swipe; nothing zooms,
 * glows or springs. Paper in light mode, warm charcoal in dark.
 */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Extrapolation, interpolate, type SharedValue, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Caption } from '@/components/campaign';
import { Fonts } from '@/constants/theme';
import { setPref } from '@/lib/prefs';
import { Button, Check, hair, tap, Txt, useTheme } from '@/ui/kit';

/** photo: share of the page height the photograph takes; pos: its focal point. */
type Page = { img: number; title: string; text: string; credit: string; photo: number; pos?: 'left' | 'center' | 'right' };
const PAGES: Page[] = [
  { img: require('@/assets/images/photos/acacia-dusk.webp'), photo: 0.5,
    title: 'Garasho dhaqan iyo guri nabaddeed.', text: 'Fiqi Group waa bulsho ku dhisan wadatashi, kalsooni iyo wax-wada-qabsi.',
    credit: 'Geed qudhac ah oo qorrax-dhac ah, Tanzania. Sawir: John Storr (PD).' },
  { img: require('@/assets/images/photos/geel-juba.webp'), photo: 0.46,
    title: 'Waxaan wada daryeelnaa kuwa u baahan.', text: 'Odayaal, culimo iyo dhallinyaro — waxaan wada dhisnaa nabad, waxaanna isku garab taagnaa marka dhibi timaado.',
    credit: 'Geel biyo cabbaya, Yontoy, Jubbada Hoose. Sawir: UN Photo (PD).' },
  { img: require('@/assets/images/photos/tooxin-xeeb.webp'), photo: 0.34,
    title: 'Lacag kasta waa la xisaabtamaa.', text: 'Qof walba wuu arki karaa waxa la helay iyo halka ay tagtay.',
    credit: 'Tooxin, Bari, Puntland. Sawir: Abdirahman Shire (PD).' },
  { img: require('@/assets/images/photos/haweeney.webp'), photo: 0.28, pos: 'right',
    title: 'Maxaa ku keenay?', text: 'Dooro inta ku habboon. App-ka ayaa sidaas kuu habaynaya; waad bedeli kartaa goor walba.',
    credit: 'Sawir tusaale ah, Muqdisho 2013. AMISOM (CC0).' },
];
const PROMISES = [
  ['Rasiid tabaruc kasta', 'Waad hubin kartaa in lacagtaadu timid.'],
  ['Laba qof ayaa ansixiya kharash kasta', 'Qofka diiwaan geliya ma ansixin karo.'],
  ['Zakadu waa sanduuq gooni ah', 'Waxaa loo qaybiyaa siddeedda qaybood oo keliya.'],
] as const;
const WANTS = [
  ['deeq', 'Inaan deeq bixiyo', 'Taageer olole, rasiidna hel.'],
  ['caawimaad', 'Inaan caawimaad codsado', 'Adiga ama qof aad taqaan.'],
  ['mutadawac', 'Inaan mutadawac noqdo', 'Waqtigaaga iyo xirfaddaada.'],
  ['war', 'Inaan la socdo warka', 'Horumarka mashaariicda.'],
] as const;

export default function Welcome() {
  const t = useTheme();
  const { width, height } = useWindowDimensions();
  const ins = useSafeAreaInsets();
  const ref = useRef<React.ComponentRef<typeof Animated.ScrollView>>(null);
  const x = useSharedValue(0);
  const [i, setI] = useState(0);
  const [wants, setWants] = useState<string[]>([]);
  const onScroll = useAnimatedScrollHandler((e) => { x.set(e.contentOffset.x); });
  const last = PAGES.length - 1;
  const usable = height - ins.top - ins.bottom;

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
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      {/* masthead: page count + skip */}
      <View style={{ paddingTop: ins.top + 8, paddingHorizontal: 22, height: ins.top + 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <Image source={require('@/assets/images/mark.png')} style={{ width: 24, height: 24 }} contentFit="contain" />
          <Text style={{ fontFamily: Fonts.serifMed, fontSize: 17, color: t.ink }}>Fiqi Group</Text>
        </View>
        {i < last ? (
          <Pressable onPress={() => finish(true)} hitSlop={12} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}>
            <Text style={{ color: t.muted, fontSize: 15 }}>Ka bood</Text>
          </Pressable>
        ) : null}
      </View>

      <Animated.ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} bounces={false}
        onScroll={onScroll} scrollEventThrottle={16} onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.x)}>
        {PAGES.map((p, k) => (
          <PageView key={p.title} p={p} k={k} x={x} width={width} photoH={Math.round(usable * p.photo)}>
            {k === 2 ? (
              <View style={{ marginTop: 6 }}>
                {PROMISES.map(([title, sub], n) => (
                  <View key={title} style={{ flexDirection: 'row', gap: 14, paddingVertical: 11, borderTopWidth: hair, borderTopColor: t.line2 }}>
                    <Text style={{ fontFamily: Fonts.serifMed, fontSize: 17, color: t.muted, width: 14, fontVariant: ['tabular-nums', 'lining-nums'] }}>{n + 1}</Text>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontSize: 15.5, color: t.ink, fontWeight: '500' }}>{title}</Text>
                      <Text style={{ fontSize: 13.5, color: t.muted, lineHeight: 19 }}>{sub}</Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
            {k === 3 ? (
              <View style={{ marginTop: 2 }}>
                {WANTS.map(([key, label, sub]) => {
                  const on = wants.includes(key);
                  return (
                    <View key={key} style={{ paddingVertical: 8, borderTopWidth: hair, borderTopColor: t.line2 }}>
                      <Check value={on} onChange={() => setWants((l) => (on ? l.filter((v) => v !== key) : [...l, key]))}
                        label={<Text><Text style={{ color: t.ink, fontWeight: '500' }}>{label}</Text>{'\n'}<Text style={{ color: t.muted, fontSize: 13.5 }}>{sub}</Text></Text>} />
                    </View>
                  );
                })}
              </View>
            ) : null}
          </PageView>
        ))}
      </Animated.ScrollView>

      {/* progress + action */}
      <View style={{ paddingHorizontal: 22, paddingBottom: ins.bottom + 16, paddingTop: 10, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', gap: 6 }} accessibilityLabel={`Bogga ${i + 1} ee ${PAGES.length}`}>
          {PAGES.map((p, k) => <Segment key={p.title} k={k} x={x} width={width} />)}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          {i === last ? (
            <Pressable onPress={() => { setPref('onboarded', true); router.replace('/soo-gal'); }} hitSlop={8} accessibilityRole="button" style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.5 : 1 })}>
              <Text style={{ color: t.ink2, fontSize: 15 }}>Akoon ma leedahay? <Text style={{ color: t.ink, fontWeight: '600', textDecorationLine: 'underline' }}>Soo gal</Text></Text>
            </Pressable>
          ) : <View style={{ flex: 1 }} />}
          <Button title={i < last ? 'Sii wad' : 'Bilow'} full={false} haptic="medium" style={{ minWidth: 140 }}
            onPress={() => (i < last ? goTo(i + 1) : finish())} />
        </View>
      </View>
    </View>
  );
}

function PageView({ p, k, x, width, photoH, children }: {
  p: Page; k: number; x: SharedValue<number>; width: number; photoH: number; children?: React.ReactNode;
}) {
  const range = [(k - 1) * width, k * width, (k + 1) * width];
  const copy = useAnimatedStyle(() => ({ opacity: interpolate(x.get(), range, [0, 1, 0], Extrapolation.CLAMP) }));
  return (
    <ScrollView style={{ width }} contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: 12, width: '100%', maxWidth: 560, alignSelf: 'center' }} showsVerticalScrollIndicator={false}>
      <View style={{ height: photoH, borderRadius: 4, overflow: 'hidden' }}>
        <Image source={p.img} style={{ width: '100%', height: '100%' }} contentFit="cover" contentPosition={p.pos ?? 'center'} transition={200} />
      </View>
      <Caption>{p.credit}</Caption>
      <Animated.View style={[{ gap: 10, marginTop: 22 }, copy]}>
        <Txt v="h1" style={{ fontSize: 31, lineHeight: 35 }}>{p.title}</Txt>
        <Txt v="body">{p.text}</Txt>
        {children}
      </Animated.View>
    </ScrollView>
  );
}

function Segment({ k, x, width }: { k: number; x: SharedValue<number>; width: number }) {
  const t = useTheme();
  const fill = useAnimatedStyle(() => ({ width: `${interpolate(x.get(), [(k - 1) * width, k * width], [0, 100], Extrapolation.CLAMP)}%` }));
  return (
    <View style={{ flex: 1, height: 2, backgroundColor: t.line2, overflow: 'hidden' }}>
      <Animated.View style={[{ height: '100%', backgroundColor: t.ink }, fill]} />
    </View>
  );
}
