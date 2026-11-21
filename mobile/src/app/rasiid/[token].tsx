/** Rasiid — a donor's receipt, read through the receipt() function (anonymous gifts stay anonymous). */
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { Share, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useLoad } from '@/lib/api';
import { SITE } from '@/lib/config';
import { money, soDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { Icon } from '@/ui/icon';
import { Button, Card, Empty, KV, Screen, Skeleton, Txt, useTheme } from '@/ui/kit';

type R = { receipt_no: string; donor_name: string | null; is_anonymous: boolean; amount: number; currency: string; fund: string; method: string;
  reference_tail: string | null; received_on: string; campaign_title: string; campaign_slug: string; org_name: string; org_phone: string | null;
  org_address: string | null; recorded_by: string | null; dedication_kind: string | null; dedication_name: string | null };
const FUND: Record<string, string> = { Guud: 'Guud', Sadaqo: 'Sadaqo', Zakada: 'Zakaat' };

export default function Receipt() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const t = useTheme();
  const { data, loading } = useLoad(async () => {
    const { data: rows } = await supabase.rpc('receipt', { p_token: token });
    return ((rows as R[] | null) || [])[0] || null;
  }, [token]);
  if (loading) return <Screen top><Skeleton h={420} r={22} /></Screen>;
  if (!data) return <Screen top><Empty icon="receipt" title="Rasiidkan lama helin" text="Hubi xiriirka, ama nala soo xiriir." /></Screen>;
  const url = `${SITE}/rasiid.html?r=${token}`;
  return (
    <Screen top>
      <Animated.View entering={FadeInDown.duration(450)}>
        <Card elevated pad={0} style={{ overflow: 'hidden' }}>
          <View style={{ backgroundColor: t.priDeep, padding: 22, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 38, height: 38, borderRadius: 10, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
                <Image source={require('@/assets/images/mark.png')} style={{ width: 30, height: 30 }} contentFit="contain" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>{data.org_name}</Text>
                <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 12 }}>Rasiid tabaruc · {data.receipt_no}</Text>
              </View>
              <Icon name="shield" size={22} color="#FFC14D" />
            </View>
            <View>
              <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12.5 }}>La helay</Text>
              <Text style={{ color: '#fff', fontFamily: 'Spectral_600SemiBold', fontSize: 40, fontVariant: ['tabular-nums'] }}>{money(data.amount, data.currency)}</Text>
            </View>
          </View>
          <View style={{ padding: 18 }}>
            <KV k="Bixiyaha" v={data.is_anonymous ? 'Bixiye qarsoodi ah' : data.donor_name} />
            {data.dedication_name ? <KV k={data.dedication_kind === 'xus' ? 'Xuska' : 'Sharafta'} v={data.dedication_name} /> : null}
            <KV k="Ololaha" v={data.campaign_title} />
            <KV k="Sanduuqa" v={FUND[data.fund] || data.fund} />
            <KV k="Habka" v={data.method} />
            <KV k="Tixraaca" v={data.reference_tail ? `••••${data.reference_tail}` : null} />
            <KV k="Taariikhda" v={soDate(data.received_on)} />
            <KV k="Diiwaan geliyay" v={data.recorded_by} />
          </View>
        </Card>
      </Animated.View>
      <Txt v="small" center>Rasiidkan waxaa laga soo saaray diiwaanka Fiqi Group. Lacag kasta waxaa la arki karaa bogga ololaha.</Txt>
      <Button title="Wadaag rasiidka" icon="share" onPress={() => Share.share({ message: `Rasiidka tabarucayga Fiqi Group: ${url}`, url })} />
    </Screen>
  );
}
