/**
 * First launch, bright and tactile — four pages, one swipe:
 *   1  Who we are     acacia at dusk
 *   2  Community      camels at the river, Lower Juba
 *   3  Accountability three promises as colour-tile cards
 *   4  You            pick what brought you here (pressable cards)
 * Each page: a big rounded photo with its caption, a bold headline, one
 * sentence. Thick green progress pills at the bottom, one green button.
 */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Extrapolation, interpolate, type SharedValue, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Caption } from '@/components/campaign';
import { catColor, Fonts, Radius } from '@/constants/theme';
import { setPref } from '@/lib/prefs';
import { Icon, type IconName } from '@/ui/icon';
import { Button, IconTile, Tactile, tap, Txt, useTheme } from '@/ui/kit';

type Page = { img: number; title: string; text: string; credit: string; photo: number; pos?: 'left' | 'center' | 'right' };
const PAGES: Page[] = [
  { img: require('@/assets/images/photos/acacia-dusk.webp'), photo: 0.46,
    title: 'Ku soo dhawoow Fiqi Group', text: 'Garasho dhaqan iyo guri nabaddeed — bulsho ku dhisan wadatashi, kalsooni iyo wax-wada-qabsi.',
    credit: 'Geed qudhac ah oo qorrax-dhac ah, Tanzania. Sawir: John Storr (PD).' },
  { img: require('@/assets/images/photos/geel-juba.webp'), photo: 0.42,
    title: 'Waxaan wada daryeelnaa kuwa u baahan', text: 'Odayaal, culimo iyo dhallinyaro — waxaan wada dhisnaa nabad, waxaanna isku garab taagnaa marka dhibi timaado.',
    credit: 'Geel biyo cabbaya, Yontoy, Jubbada Hoose. Sawir: UN Photo (PD).' },
  { img: require('@/assets/images/photos/tooxin-xeeb.webp'), photo: 0.24,
    title: 'Lacag kasta waa la xisaabtamaa', text: 'Qof walba wuu arki karaa waxa la helay iyo halka ay tagtay.',
    credit: 'Tooxin, Bari, Puntland. Sawir: Abdirahman Shire (PD).' },
  { img: require('@/assets/images/photos/haweeney.webp'), photo: 0.2, pos: 'right',
    title: 'Maxaa ku keenay?', text: 'Dooro inta ku habboon — app-ka ayaa sidaas kuu habaynaya.',
    credit: 'Sawir tusaale ah, Muqdisho 2013. AMISOM (CC0).' },
];
const PROMISES: [IconName, string, string, string][] = [
  ['receipt', 'Rasiid tabaruc kasta', 'Waad hubin kartaa in lacagtaadu timid.', 'Biyo'],
  ['checkCircle', 'Laba qof ayaa ansixiya', 'Kharash kasta — qof aan diiwaan gelin.', 'Kale'],
  ['shield', 'Zakadu waa gooni', 'Sanduuq u gaar ah, siddeedda qaybood.', 'Cunto'],
];
const WANTS: [string, IconName, string, string][] = [
  ['deeq', 'heart', 'Bixi deeq', 'Kale'],
  ['caawimaad', 'hand', 'Codso caawimaad', 'Caafimaad'],
  ['mutadawac', 'people', 'Noqo mutadawac', 'Hoy'],
  ['war', 'bell', 'La soco warka', 'Biyo'],
];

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
      <View style={{ paddingTop: ins.top + 8, paddingHorizontal: 20, height: ins.top + 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <Image source={require('@/assets/images/mark.png')} style={{ width: 30, height: 30 }} contentFit="contain" />
          <Text style={{ fontFamily: Fonts.black, fontSize: 18, color: t.ink }}>Fiqi Group</Text>
        </View>
        {i < last ? (
          <Pressable onPress={() => finish(true)} hitSlop={12} accessibilityRole="button"
            style={({ pressed }) => ({ paddingHorizontal: 14, paddingVertical: 7, borderRadius: Radius.pill, backgroundColor: pressed ? t.surface3 : t.surface2 })}>
            <Text style={{ fontFamily: Fonts.heavy, color: t.muted, fontSize: 14 }}>Ka bood</Text>
          </Pressable>
        ) : null}
      </View>

      <Animated.ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} bounces={false}
        onScroll={onScroll} scrollEventThrottle={16} onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.x)}>
        {PAGES.map((p, k) => (
          <PageView key={p.title} p={p} k={k} x={x} width={width} photoH={Math.round(usable * p.photo)}>
            {k === 2 ? (
              <View style={{ gap: 10, marginTop: 4 }}>
                {PROMISES.map(([ic, title, sub, cat]) => (
                  <View key={title} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: Radius.lg, borderWidth: 2, borderBottomWidth: 5, borderColor: t.line }}>
                    <IconTile icon={ic} cat={cat} size={42} />
                    <View style={{ flex: 1 }}>
                      <Txt v="h3">{title}</Txt>
                      <Txt v="small">{sub}</Txt>
                    </View>
                    <Icon name="check" size={20} color={t.pri} width={3} />
                  </View>
                ))}
              </View>
            ) : null}
            {k === 3 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
                {WANTS.map(([key, icon, label, cat]) => {
                  const on = wants.includes(key);
                  const cc = catColor(cat);
                  return (
                    <Tactile key={key} role="checkbox" label={label} color={on ? cc.soft : t.surface} edge={on ? cc.c : t.line} border={on ? cc.c : t.line} radius={Radius.lg}
                      onPress={() => setWants((l) => (on ? l.filter((v) => v !== key) : [...l, key]))} style={{ width: '48%', flexGrow: 1 }}>
                      <View style={{ padding: 12, gap: 10, minHeight: 104 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <IconTile icon={icon} cat={cat} size={40} />
                          <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: on ? cc.c : t.line2, backgroundColor: on ? cc.c : t.surface, alignItems: 'center', justifyContent: 'center' }}>
                            {on ? <Icon name="check" size={14} color="#FFFFFF" width={3} /> : null}
                          </View>
                        </View>
                        <Txt v="h3" style={{ fontSize: 16 }}>{label}</Txt>
                      </View>
                    </Tactile>
                  );
                })}
              </View>
            ) : null}
          </PageView>
        ))}
      </Animated.ScrollView>

      <View style={{ paddingHorizontal: 20, paddingBottom: ins.bottom + 14, paddingTop: 10, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }} accessibilityLabel={`Bogga ${i + 1} ee ${PAGES.length}`}>
          {PAGES.map((p, k) => <Dot key={p.title} k={k} x={x} width={width} />)}
        </View>
        <Button title={i < last ? 'Sii wad' : wants.length ? 'Bilow' : 'Bilow — waan eegayaa'} icon={i < last ? 'arrow' : 'check'} haptic="medium"
          onPress={() => (i < last ? goTo(i + 1) : finish())} />
        {i === last ? (
          <Pressable onPress={() => { setPref('onboarded', true); router.replace('/soo-gal'); }} hitSlop={8} accessibilityRole="button" style={{ alignSelf: 'center' }}>
            <Text style={{ color: t.ink2, fontSize: 15, fontFamily: Fonts.bold }}>Akoon ma leedahay? <Text style={{ color: t.pri2, fontFamily: Fonts.black }}>Soo gal</Text></Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function PageView({ p, k, x, width, photoH, children }: {
  p: Page; k: number; x: SharedValue<number>; width: number; photoH: number; children?: React.ReactNode;
}) {
  const range = [(k - 1) * width, k * width, (k + 1) * width];
  const copy = useAnimatedStyle(() => ({
    opacity: interpolate(x.get(), range, [0, 1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(x.get(), range, [16, 0, 16], Extrapolation.CLAMP) }],
  }));
  return (
    <ScrollView style={{ width }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 12, width: '100%', maxWidth: 560, alignSelf: 'center' }} showsVerticalScrollIndicator={false}>
      <View style={{ height: photoH, borderRadius: Radius.xl, overflow: 'hidden', borderBottomWidth: 5, borderBottomColor: '#D3DED7' }}>
        <Image source={p.img} style={{ width: '100%', height: '100%' }} contentFit="cover" contentPosition={p.pos ?? 'center'} transition={200} />
      </View>
      <Caption>{p.credit}</Caption>
      <Animated.View style={[{ gap: 10, marginTop: 16 }, copy]}>
        <Txt v="h1" style={{ fontSize: 29, lineHeight: 33 }}>{p.title}</Txt>
        <Txt v="body">{p.text}</Txt>
        {children}
      </Animated.View>
    </ScrollView>
  );
}

function Dot({ k, x, width }: { k: number; x: SharedValue<number>; width: number }) {
  const t = useTheme();
  const st = useAnimatedStyle(() => {
    const on = interpolate(x.get(), [(k - 1) * width, k * width, (k + 1) * width], [0, 1, 0], Extrapolation.CLAMP);
    return { width: 10 + on * 22, opacity: 0.35 + on * 0.65 };
  });
  return <Animated.View style={[{ height: 10, borderRadius: 5, backgroundColor: t.pri }, st]} />;
}
