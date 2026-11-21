/**
 * Tabaruc — giving to one campaign.
 *
 * Online (when an administrator has switched WaafiPay on): the donor picks
 * an amount, gets a PIN prompt on their own phone, and the app polls until
 * WaafiPay answers. The app never sees a WaafiPay key or the PIN.
 * Otherwise: the organisation's mobile-money numbers, copyable, and a
 * one-tap WhatsApp message to send the SMS reference.
 */
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, Share, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming, ZoomIn } from 'react-native-reanimated';

import { Radius } from '@/constants/theme';
import { type Campaign, getCampaign, getOrg, type Org, useLoad } from '@/lib/api';
import { digits, intlPhone, money, moneyShort } from '@/lib/format';
import { SITE } from '@/lib/config';
import { receipts } from '@/lib/prefs';
import { supabase } from '@/lib/supabase';
import { Icon } from '@/ui/icon';
import { Button, Card, Check, Empty, Field, Notice, Screen, Segmented, Skeleton, tap, Txt, useTheme } from '@/ui/kit';
import { useToast } from '@/ui/toast';

const PRESETS = [10, 25, 50, 100];
const FUNDS: [string, string, string][] = [['Guud', 'Guud', 'Halka ugu baahida badan'], ['Sadaqo', 'Sadaqo', 'Sadaqo ikhtiyaari ah'], ['Zakada', 'Zakaat', 'Sanduuq gooni ah']];

function normalizePhone(input: string) {
  let d = digits(input);
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('252')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  return /^[1-9][0-9]{8}$/.test(d) ? d : null;
}
const wallet = (d: string) => ({ '61': 'EVC Plus', '77': 'EVC Plus', '63': 'Zaad', '90': 'Sahal' } as Record<string, string>)[d.slice(0, 2)] || null;

async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('waafi-bixi', { body });
  if (error) {
    let msg = '';
    try { msg = (await (error as { context?: Response }).context?.json())?.error || ''; } catch { /* not JSON */ }
    const e = new Error(msg || 'Xiriirka lama helin. Hubi internetkaaga oo isku day mar kale.') as Error & { offline?: boolean };
    e.offline = !(error as { context?: unknown }).context;
    throw e;
  }
  return data as { state: 'pending' | 'approved' | 'declined'; reference: string; message?: string; amount?: number; receipt_token?: string };
}

/** Ask WaafiPay every 4 s for up to 3 minutes; null if it never answered. */
async function poll(reference: string, stopped: () => boolean) {
  const until = Date.now() + 180_000;
  while (!stopped() && Date.now() < until) {
    await new Promise((r) => setTimeout(r, 4000));
    try { const r = await call({ action: 'status', reference }); if (r.state !== 'pending') return r; } catch { /* a dropped poll is fine */ }
  }
  return null;
}

export default function Give() {
  const { slug, lacag } = useLocalSearchParams<{ slug: string; lacag?: string }>();
  const t = useTheme();
  const { data, loading } = useLoad(async () => {
    const [d, org] = await Promise.all([getCampaign(String(slug)), getOrg()]);
    return d ? { c: d.campaign, zakat: d.zakat, org } : null;
  }, [slug]);
  if (loading) return <Screen top><Skeleton h={60} /><Skeleton h={200} r={20} /></Screen>;
  if (!data) return <Screen top><Empty icon="flag" title="Ololahan lama helin" /></Screen>;
  if (data.c.status !== 'furan') return <Screen top><Empty icon="lock" title="Ololahan waa xiran yahay" text="Tabaruc cusub ma qaato. Mahadsanid." /></Screen>;
  return data.org?.online_payments_enabled
    ? <Online c={data.c} zakat={data.zakat} org={data.org} start={Number(lacag) || undefined} />
    : <Manual c={data.c} org={data.org} t={t} />;
}

/* ================================================================ online */
function Online({ c, zakat, org, start }: { c: Campaign; zakat: boolean; org: Org; start?: number }) {
  const t = useTheme();
  const toast = useToast();
  const impact = (c.impact || []).filter((x) => x.amount >= 1 && x.amount <= 2000 && x.label).sort((a, b) => a.amount - b.amount).slice(0, 4);
  const presets = impact.length ? impact.map((x) => Number(x.amount)) : PRESETS;
  const [amount, setAmount] = useState<number>(start && start >= 1 && start <= 2000 ? start : (presets[1] ?? presets[0]));
  const [custom, setCustom] = useState(start && !presets.includes(start) ? String(start) : '');
  const [fund, setFund] = useState('Guud');
  const [name, setName] = useState('');
  const [anon, setAnon] = useState(false);
  const [phone, setPhone] = useState('');
  const [ded, setDed] = useState(false);
  const [dedKind, setDedKind] = useState<'xus' | 'sharaf'>('xus');
  const [dedName, setDedName] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [stage, setStage] = useState<'form' | 'wait' | 'done' | 'declined' | 'unsure'>('form');
  const [result, setResult] = useState<{ reference?: string; message?: string; receipt_token?: string; amount?: number }>({});
  const stop = useRef(false);
  useEffect(() => () => { stop.current = true; }, []);

  const d = normalizePhone(phone);
  const ok = amount >= 1 && amount <= 2000;
  const what = impact.find((x) => Number(x.amount) === amount)?.label;

  const pay = async () => {
    setErr(null);
    if (!ok) return setErr('Lacagtu waa inay u dhaxaysaa $1 iyo $2,000.');
    if (!d) return setErr('Lambarka telefoonku sax ma aha. Tusaale: 61 512 3456');
    if (name.trim().length < 2 && !anon) return setErr('Geli magacaaga, ama dooro in aan magacaaga la muujin.');
    if (ded && dedName.trim().length < 2) return setErr('Geli magaca qofka aad u bixinayso.');
    tap('medium');
    setStage('wait');
    let reference = '';
    try {
      const r = await call({ action: 'start', campaign_id: c.campaign_id, amount, fund, donor_name: name.trim(), is_anonymous: anon, phone: d,
        dedication_kind: ded ? dedKind : null, dedication_name: ded ? dedName.trim() : null });
      reference = r.reference;
      if (r.state !== 'pending') return finish(r);
    } catch (e) {
      const x = e as Error & { offline?: boolean };
      if (x.offline) { setResult({ reference: '—' }); setStage('unsure'); } else { setErr(x.message); setStage('form'); }
      return;
    }
    const r = await poll(reference, () => stop.current);
    if (r) return finish(r);
    if (!stop.current) { setResult({ reference }); setStage('unsure'); }
  };
  const finish = (r: Awaited<ReturnType<typeof call>>) => {
    setResult(r);
    if (r.state === 'approved') {
      tap('success'); setStage('done'); toast('Mahadsanid — tabaruca waa la helay');
      if (r.receipt_token) receipts.add({ token: r.receipt_token, title: c.title, amount: Number(r.amount ?? amount), at: new Date().toISOString() });
    }
    else { tap('warning'); setStage('declined'); }
  };

  if (stage === 'wait') return <Waiting phone={d!} amount={amount} />;
  if (stage === 'done') {
    return (
      <Screen top>
        <Animated.View entering={ZoomIn.springify()} style={{ alignItems: 'center', gap: 14, paddingTop: 30 }}>
          <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: t.pri, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="check" size={40} color={t.onPri} width={2.6} />
          </View>
          <Txt v="display" center>Mahadsanid</Txt>
          <Txt center>{money(result.amount ?? amount)} ayaa la helay oo lagu daray “{c.title}”.</Txt>
          {ded && dedName.trim() ? <Txt v="small" center>{dedKind === 'xus' ? `Xuska ${dedName.trim()} — Alle ha ka aqbalo, hana u noqoto sadaqo jaariya.` : `Sharafta ${dedName.trim()}.`}</Txt> : null}
        </Animated.View>
        {result.receipt_token ? <Button title="Fur rasiidkaaga" icon="receipt" onPress={() => router.replace({ pathname: '/rasiid/[token]', params: { token: result.receipt_token! } })} /> : null}
        <Button title="Ku wadaag saaxiibbada" kind="secondary" icon="share" onPress={() => Share.share({ message: `Waxaan taageeray "${c.title}" — Fiqi Group. Adna ka qayb qaado: ${SITE}/o/${c.slug}` })} />
        <Card style={{ gap: 6 }}>
          <Txt v="h3">Waqti ma haysaa?</Txt>
          <Txt v="small">Mutadawiciinta ayaa mashaariicdan fuliya — caafimaad, gaadiid, qaybinta gargaarka.</Txt>
          <Button title="Noqo mutadawac" kind="ghost" small icon="hand" full={false} onPress={() => router.replace('/mutadawac')} />
        </Card>
        <Txt v="small" center>Tixraac: {result.reference}</Txt>
      </Screen>
    );
  }
  if (stage === 'declined' || stage === 'unsure') {
    return (
      <Screen top>
        <Empty icon={stage === 'declined' ? 'alert' : 'clock'} title={stage === 'declined' ? 'Lacag lama bixin' : 'Weli lama xaqiijin'}
          text={stage === 'declined' ? `${result.message || 'Lacag-bixintu ma dhicin.'} Wax lacag ah lagama jarin xisaabtaada.`
            : 'Haddii aad PIN-ka gelisay oo lacag lagaa jaray, si toos ah ayaa loo diiwaan gelin doonaa marka WaafiPay xaqiijiyo — looma baahna inaad mar kale bixiso.'} />
        {result.reference ? <Txt v="small" center>Tixraacaaga: {result.reference}</Txt> : null}
        <Button title="Isku day mar kale" onPress={() => setStage('form')} />
      </Screen>
    );
  }

  return (
    <Screen top>
      <View style={{ gap: 4 }}>
        <Txt v="eyebrow">Tabaruc online</Txt>
        <Txt v="h1">{c.title}</Txt>
      </View>

      <View style={{ gap: 10 }}>
        <Txt v="label">Qiimaha (USD)</Txt>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {presets.map((v) => {
            const on = amount === v && !custom;
            return (
              <Pressable key={v} onPress={() => { tap(); setAmount(v); setCustom(''); }} accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={{ flex: 1, minHeight: 54, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: on ? t.pri : t.surface, borderWidth: 1, borderColor: on ? t.pri : t.line2 }}>
                <Text style={{ fontSize: 17, fontWeight: '800', color: on ? t.onPri : t.ink }}>${v}</Text>
              </Pressable>
            );
          })}
        </View>
        <TextInput value={custom} onChangeText={(v) => { setCustom(v); setAmount(Number(v) || 0); }} keyboardType="decimal-pad" placeholder="Qiime kale"
          placeholderTextColor={t.muted} accessibilityLabel="Qiime kale"
          style={{ minHeight: 50, borderRadius: Radius.md, borderWidth: 1, borderColor: custom ? t.pri : t.line2, paddingHorizontal: 14, fontSize: 16, color: t.ink, backgroundColor: t.surface }} />
        {what ? (
          <Animated.View entering={FadeIn} style={{ flexDirection: 'row', gap: 8, padding: 12, borderRadius: Radius.md, backgroundColor: t.priSoft }}>
            <Icon name="sparkle" size={18} color={t.pri} />
            <Text style={{ flex: 1, color: t.pri, fontSize: 14, fontWeight: '600' }}>{money(amount)} — {what}</Text>
          </Animated.View>
        ) : null}
      </View>

      <View style={{ gap: 10 }}>
        <Txt v="label">Sanduuqa</Txt>
        <Segmented options={FUNDS.filter(([k]) => k !== 'Zakada' || zakat).map(([k, l]) => [k, l] as [string, string])} value={fund} onChange={setFund} />
        <Txt v="small">{FUNDS.find(([k]) => k === fund)?.[2]}</Txt>
      </View>

      <Field label="Magacaaga" value={name} onChangeText={setName} autoComplete="name" placeholder="Magacaaga" />
      <Field label="Lambarka telefoonka" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" placeholder="61 512 3456"
        hint={d ? `${wallet(d) || 'Lambar'} · +252 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}` : 'Lambarka xisaabta lacagta ee aad ka bixinayso'} />
      <Check label="Ha muujin magacayga bogga dadweynaha" value={anon} onChange={setAnon} />
      <Check label="U bixi magaca qof kale (xus ama sharaf)" value={ded} onChange={setDed} />
      {ded ? (
        <Animated.View entering={FadeIn} style={{ gap: 12, padding: 14, borderRadius: Radius.md, borderWidth: 1, borderStyle: 'dashed', borderColor: t.pri, backgroundColor: t.priTint }}>
          <Segmented<'xus' | 'sharaf'> options={[['xus', 'Xus — qof dhintay'], ['sharaf', 'Sharaf — qof nool']]} value={dedKind} onChange={setDedKind} />
          <Field label="Magaca qofka" value={dedName} onChangeText={setDedName} placeholder="Magaca" hint="Wuxuu ka muuqanayaa rasiidka iyo liiska bixiyayaasha." />
        </Animated.View>
      ) : null}

      {err ? <Notice tone="bad" text={err} /> : null}
      <Button title={ok ? `Bixi ${money(amount)}` : 'Dooro qiime'} disabled={!ok} icon="lock" haptic="medium" onPress={pay} />
      <Txt v="small" center>Telefoonkaaga ayaa lagu weydiin doonaa PIN-ka. Lacagta waxaa qaada WaafiPay — Fiqi Group ma arko PIN-kaaga.{org.online_payment_note ? ` ${org.online_payment_note}` : ''}</Txt>
    </Screen>
  );
}

function Waiting({ phone, amount }: { phone: string; amount: number }) {
  const t = useTheme();
  const s = useSharedValue(0);
  useEffect(() => { s.value = withRepeat(withTiming(1, { duration: 1400 }), -1, false); }, [s]);
  const ring = useAnimatedStyle(() => ({ transform: [{ scale: 1 + s.value * 0.9 }], opacity: 0.45 * (1 - s.value) }));
  return (
    <Screen top>
      <View style={{ alignItems: 'center', gap: 18, paddingTop: 50 }}>
        <View style={{ width: 120, height: 120, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View style={[{ position: 'absolute', width: 120, height: 120, borderRadius: 60, backgroundColor: t.pri }, ring]} />
          <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: t.priSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="mobile" size={38} color={t.pri} />
          </View>
        </View>
        <Txt v="h1" center>Eeg telefoonkaaga</Txt>
        <Txt center>Codsi ayaa loo diray +252 {phone.slice(0, 2)} ••• {phone.slice(-4)}. Geli PIN-kaaga si aad u xaqiijiso {money(amount)}.</Txt>
        <Txt v="small" center>Ha xirin shaashaddan. Inta badan waxay qaadataa hal daqiiqo.</Txt>
      </View>
    </Screen>
  );
}

/* ================================================================ manual */
function Manual({ c, org }: { c: Campaign; org: Org | null; t: ReturnType<typeof useTheme> }) {
  const t = useTheme();
  const toast = useToast();
  const lines: [string, string | null | undefined][] = [['EVC Plus', org?.evc_number], ['Zaad', org?.zaad_number], ['Sahal', org?.sahal_number], ['eDahab', org?.edahab_number]];
  const has = lines.filter(([, v]) => v);
  const wa = org?.whatsapp || org?.phone;
  return (
    <Screen top>
      <View style={{ gap: 4 }}>
        <Txt v="eyebrow">Deeq bixi</Txt>
        <Txt v="h1">{c.title}</Txt>
        <Txt>U dir lacagta mid ka mid ah lambarradan, kadib noo soo dir tixraaca SMS-ka si magacaaga loogu diiwaan geliyo ololahan oo aad u hesho rasiid.</Txt>
      </View>
      {has.length ? (
        <Card pad={6}>
          {has.map(([k, v], i) => (
            <Pressable key={k} onPress={async () => { await Clipboard.setStringAsync(String(v)); toast(`${k}: lambarka waa la koobiyeeyay`); }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: t.line }}>
              <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: t.priSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="mobile" size={20} color={t.pri} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt v="small">{k}</Txt>
                <Txt v="num" style={{ fontSize: 18 }}>{v}</Txt>
              </View>
              <Icon name="copy" size={18} color={t.muted} />
            </Pressable>
          ))}
        </Card>
      ) : <Notice tone="warn" text="Lambarrada lacag-bixinta weli lama gelin. Nala soo xiriir." />}
      {org?.hawala_details ? <Card><Txt v="label">Xawaalad</Txt><Txt style={{ marginTop: 4 }}>{org.hawala_details}</Txt></Card> : null}
      {org?.bank_details ? <Card><Txt v="label">Bangi</Txt><Txt style={{ marginTop: 4 }}>{org.bank_details}</Txt></Card> : null}
      {org?.payment_note ? <Notice text={org.payment_note} /> : null}
      {wa ? (
        <Button title="U dir tixraaca WhatsApp" icon="wa" onPress={() => Linking.openURL(`https://wa.me/${intlPhone(wa)}?text=${encodeURIComponent(`Asc, waxaan lacag u diray ololaha "${c.title}". Tixraaca SMS-ka: `)}`)} />
      ) : null}
      <Txt v="small" center>Ololahan wuxuu hadda haystaa {moneyShort(c.total_raised, c.currency)}. Tabaruc kasta waa la diiwaan geliyaa, wuxuuna ka muuqanayaa bogga ololaha.</Txt>
    </Screen>
  );
}
