/** First launch: three calm slides — who we are, how money is accounted for, what you can do. */
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { setPref } from '@/lib/prefs';
import { Icon, type IconName } from '@/ui/icon';
import { Button, tap } from '@/ui/kit';

const SLIDES: { img: number; eyebrow: string; title: string; text: string; points: [IconName, string][] }[] = [
  { img: require('@/assets/images/photos/hero.webp'), eyebrow: 'Ku soo dhawoow', title: 'Fiqi Group', text: 'Nabad, dhaqan iyo horumar bulsho — odayaal, culimo iyo dhallinyaro wada shaqaynaya.',
    points: [['people', 'Bulsho isku duuban'], ['shield', 'Nabad iyo wadatashi']] },
  { img: require('@/assets/images/photos/biyo-qaadid.webp'), eyebrow: 'Hufnaan', title: 'Lacag kasta waa la xisaabtamaa', text: 'Tabaruc kasta waa la diiwaan geliyaa. Kharash kasta waxaa ansixiya qof aan diiwaan gelin. Cid walba way arki kartaa.',
    points: [['receipt', 'Rasiid tabaruc kasta'], ['checkCircle', 'Labo qof ayaa ansixiya']] },
  { img: require('@/assets/images/photos/kaalmo-caafimaad.webp'), eyebrow: 'Adiga', title: 'Bixi, codso, nala hadal', text: 'Taageer olole, codso caawimaad adiga ama qof aad taqaan, ama fariin noo soo dir — akoon looma baahna.',
    points: [['heart', 'Deeq EVC, Zaad, Sahal'], ['chat', 'Wada-hadal toos ah']] },
];

export default function Welcome() {
  const { width, height } = useWindowDimensions();
  const ins = useSafeAreaInsets();
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [i, setI] = useState(0);
  const finish = () => { setPref('onboarded', true); router.replace('/'); };
  const next = () => { tap(); if (i < SLIDES.length - 1) ref.current?.scrollTo({ x: (i + 1) * width, animated: true }); else finish(); };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setI(Math.round(e.nativeEvent.contentOffset.x / width));

  return (
    <View style={{ flex: 1, backgroundColor: '#0B1612' }}>
      <ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScroll} onScroll={onScroll} scrollEventThrottle={32}>
        {SLIDES.map((s) => (
          <View key={s.title} style={{ width, height }}>
            <Image source={s.img} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} contentFit="cover" />
            <LinearGradient colors={['rgba(8,20,15,0.2)', 'rgba(8,20,15,0.55)', 'rgba(8,20,15,0.97)']} locations={[0, 0.45, 0.8]} style={{ position: 'absolute', inset: 0 }} />
            <Animated.View entering={FadeIn.duration(600)} style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: 26, paddingBottom: ins.bottom + 150, gap: 14, maxWidth: 560 }}>
              <Text style={{ color: '#E8C987', fontSize: 12, fontWeight: '800', letterSpacing: 1.6, textTransform: 'uppercase' }}>{s.eyebrow}</Text>
              <Text style={{ color: '#fff', fontFamily: 'Spectral_600SemiBold', fontSize: 38, lineHeight: 43, letterSpacing: -0.6 }}>{s.title}</Text>
              <Text style={{ color: 'rgba(255,255,255,0.82)', fontSize: 16, lineHeight: 24 }}>{s.text}</Text>
              <View style={{ gap: 10, marginTop: 6 }}>
                {s.points.map(([ic, l]) => (
                  <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ width: 32, height: 32, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name={ic} size={17} color="#E8C987" />
                    </View>
                    <Text style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>{l}</Text>
                  </View>
                ))}
              </View>
            </Animated.View>
          </View>
        ))}
      </ScrollView>

      <View style={{ position: 'absolute', top: ins.top + 10, right: 20 }}>
        <Pressable onPress={finish} hitSlop={12}><Text style={{ color: 'rgba(255,255,255,0.8)', fontWeight: '700', fontSize: 14.5 }}>Ka bood</Text></Pressable>
      </View>
      <View style={{ position: 'absolute', left: 26, right: 26, bottom: ins.bottom + 30, gap: 18 }}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {SLIDES.map((s, k) => <View key={s.title} style={{ height: 6, width: k === i ? 26 : 6, borderRadius: 3, backgroundColor: k === i ? '#E8C987' : 'rgba(255,255,255,0.35)' }} />)}
        </View>
        <Button title={i < SLIDES.length - 1 ? 'Xiga' : 'Bilow'} kind="gold" icon={i < SLIDES.length - 1 ? 'arrow' : 'check'} onPress={next} />
      </View>
    </View>
  );
}
