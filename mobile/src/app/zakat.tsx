/**
 * Xisaabiyaha zakada — add up zakatable wealth, subtract debts due now,
 * compare with the nisab (85 g of gold) and 2.5% is due. Nothing typed here
 * leaves the phone. Then give it to a campaign the committee marked as
 * zakat-eligible, into the separate Zakada fund.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Radius } from '@/constants/theme';
import { getOrg, useLoad } from '@/lib/api';
import { money, soDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { Icon } from '@/ui/icon';
import { Card, Check, Notice, Screen, tap, Txt, useTheme } from '@/ui/kit';

const GOLD = 85;
const RATE = 0.025;
const FIELDS: [string, string, string][] = [
  ['cash', 'Lacag caddaan, bangi iyo mobile', 'EVC, Zaad, Sahal — wixii aad hadda haysato'],
  ['gold', 'Dahab iyo lacag (qiimaha maanta)', 'Aan ahayn dahabka la xirto, haddii madhabkaagu sidaas qabo'],
  ['trade', 'Alaabta ganacsiga', 'Qiimaha iibka ee alaabta loo hayo iib'],
  ['owed', 'Lacag lagu leeyahay oo la filayo', 'Deyn aad hubto in lagu soo celin doono'],
  ['invest', 'Saamiyo iyo maalgashi', 'Qiimaha suuqa'],
];
const num = (v: string) => { const n = Number(String(v).replace(/[, ]/g, '')); return Number.isFinite(n) && n > 0 ? n : 0; };

export default function Zakat() {
  const t = useTheme();
  const { data } = useLoad(async () => {
    const [org, camps] = await Promise.all([
      getOrg(),
      supabase.from('campaigns').select('slug, title, summary').eq('zakat_eligible', true).eq('is_published', true).eq('status', 'furan').limit(6),
    ]);
    const s = await supabase.from('org_settings').select('nisab_updated_on').eq('id', 1).maybeSingle();
    return { org, camps: (camps.data || []) as { slug: string; title: string; summary: string | null }[], updated: (s.data as { nisab_updated_on?: string } | null)?.nisab_updated_on };
  });
  const [v, setV] = useState<Record<string, string>>({});
  const [debt, setDebt] = useState('');
  const [gold, setGold] = useState('');
  const [hawl, setHawl] = useState(true);

  const r = useMemo(() => {
    const assets = FIELDS.reduce((s, [k]) => s + num(v[k] || ''), 0);
    const net = Math.max(0, assets - num(debt));
    const nisab = data?.org?.nisab_usd ? Number(data.org.nisab_usd) : num(gold) * GOLD;
    let due: number | null = null; let note = 'Geli hantidaada si aad u aragto zakada.';
    if (assets && !nisab) note = 'Geli qiimaha dahabka si loo ogaado nisaabka.';
    else if (assets && net < nisab) { due = 0; note = `Hantidaadu kama gaarin nisaabka (${money(nisab)}) — zakadu kuguma waajibin hadda. Sadaqo waa la qaataa mar walba.`; }
    else if (assets && !hawl) { due = 0; note = 'Zakadu waxay waajibtaa marka hantidu kaa haysay sannad hijri ah oo buuxa (xawl).'; }
    else if (assets) { due = Math.round(net * RATE * 100) / 100; note = '2.5% hantida zakada leh.'; }
    return { net, nisab, due, note };
  }, [v, debt, gold, hawl, data]);

  const input = (label: string, hint: string, value: string, on: (s: string) => void, minus?: boolean) => (
    <View key={label} style={{ gap: 6 }}>
      <Txt v="label">{label}</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 50, borderRadius: Radius.md, borderWidth: 1, borderColor: t.line2, backgroundColor: t.surface, paddingHorizontal: 14 }}>
        <Text style={{ color: minus ? t.bad : t.muted, fontWeight: '700', marginRight: 6 }}>{minus ? '−$' : '$'}</Text>
        <TextInput value={value} onChangeText={on} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={t.muted} style={{ flex: 1, fontSize: 17, color: t.ink }} accessibilityLabel={label} />
      </View>
      <Txt v="small">{hint}</Txt>
    </View>
  );

  return (
    <Screen top>
      <Txt>Xisaabi zakadaada. Waxba lagama diro taleefankaaga — xisaabtu halkan ayay ku dhacdaa.</Txt>
      {FIELDS.map(([k, l, h]) => input(l, h, v[k] || '', (s) => setV((x) => ({ ...x, [k]: s }))))}
      {input('Ka jar: deymaha hadda lagaa rabo', 'Kirada, biilasha iyo deynta waqtigeedu yimid', debt, setDebt, true)}
      {data?.org?.nisab_usd
        ? <Notice text={`Nisaabka: ${money(data.org.nisab_usd)} (${GOLD}g dahab${data.updated ? `, ${soDate(data.updated)}` : ''})`} />
        : input('Qiimaha dahabka garaamkii maanta (USD)', `Nisaabku waa ${GOLD} garaam oo dahab ah.`, gold, setGold)}
      <Check label="Hantidani waxay i haysay sannad hijri ah oo buuxa (xawl)" value={hawl} onChange={setHawl} />

      <Card elevated style={{ backgroundColor: t.priDeep, borderColor: t.priDeep }}>
        <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12.5, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' }}>Zakadaada</Text>
        <Animated.Text key={String(r.due)} entering={FadeIn} style={{ color: '#fff', fontFamily: 'Spectral_600SemiBold', fontSize: 44, marginTop: 4, fontVariant: ['tabular-nums'] }}>
          {r.due == null ? '—' : money(r.due)}
        </Animated.Text>
        <View style={{ flexDirection: 'row', gap: 16, marginTop: 8 }}>
          <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13 }}>Hantida: <Text style={{ color: '#fff', fontWeight: '700' }}>{money(r.net)}</Text></Text>
          <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13 }}>Nisaab: <Text style={{ color: '#fff', fontWeight: '700' }}>{r.nisab ? money(r.nisab) : '—'}</Text></Text>
        </View>
        <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 14, lineHeight: 20, marginTop: 10 }}>{r.note}</Text>
      </Card>

      {r.due ? (
        <View style={{ gap: 10 }}>
          <Txt v="eyebrow">Ololeyaasha zakada qaata</Txt>
          {data?.camps.length ? data.camps.map((c) => (
            <Pressable key={c.slug} onPress={() => { tap(); router.push({ pathname: '/bixi/[slug]', params: { slug: c.slug, lacag: String(Math.min(2000, Math.ceil(r.due!))) } }); }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: Radius.md, borderWidth: 1, borderColor: pressed ? t.pri : t.line, backgroundColor: t.surface })}>
              <View style={{ flex: 1 }}>
                <Txt v="h3">{c.title}</Txt>
                {c.summary ? <Txt v="small" numberOfLines={2}>{c.summary}</Txt> : null}
              </View>
              <Icon name="chevron" size={16} color={t.muted} />
            </Pressable>
          )) : <Notice text='Weli olole zakada qaata lama daabicin. Zakadaada waxaad ku diri kartaa lambarrada lacag-bixinta — sheeg "zakada" si sanduuqa saxda ah loo geliyo.' />}
        </View>
      ) : null}
    </Screen>
  );
}
