/**
 * Codso caawimaad — the same four steps as the website (what, situation,
 * contact, review), sent through submit_help_request(), plus the status
 * check with the reference and the last four digits of the phone.
 */
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Linking, Pressable, Share, Text, View } from 'react-native';
import Animated, { FadeInRight, ZoomIn } from 'react-native-reanimated';

import { Radius, Space } from '@/constants/theme';
import { digits, isEmail, soDate } from '@/lib/format';
import { friendly, supabase } from '@/lib/supabase';
import { Icon, type IconName } from '@/ui/icon';
import { Button, Card, Check, Field, KV, Notice, Screen, Segmented, tap, Txt, useTheme } from '@/ui/kit';
import { useToast } from '@/ui/toast';

const CATS: [string, string, IconName][] = [
  ['Caafimaad', 'Daawo, isbitaal', 'heart'], ['Aas', 'Kharashka aaska', 'flag'], ['Cunto', 'Raashin qoys', 'inbox'],
  ['Biyo', 'Ceel, biyo la’aan', 'water'], ['Hoy', 'Guri, barakac', 'home'], ['Waxbarasho', 'Dugsi, buugaag', 'report'],
  ['Mag / Diya', 'Xal beeleed', 'shield'], ['Khilaaf', 'Wadatashi', 'people'], ['Kale', 'Wax kale', 'help'],
];
const PROMPTS: Record<string, string> = {
  Caafimaad: 'Xanuunka, isbitaalka, kharashka daawada ama qalliinka (qiyaas), iyo inuu jiro warqad dhakhtar.',
  Aas: 'Qofka geeriyooday iyo goorta, meesha aaska, iyo kharashka loo baahan yahay.',
  Cunto: 'Imisa qof ayaa qoyska ku jira, intee in le’eg ayaad cunto la’aan ahaydeen, iyo sababta.',
  Biyo: 'Ceelka ama ilaha biyaha, waxa ku dhacay, imisa qoys ayaa isticmaala.',
  Hoy: 'Sababta hoy la’aanta (barakac, dab, kiro), imisa qof, iyo meesha aad hadda joogtaan.',
  Waxbarasho: 'Ardayga, fasalka iyo dugsiga, iyo lacagta loo baahan yahay.',
  'Mag / Diya': 'Waxa dhacay, beelaha ku lug leh, iyo heerka xalka hadda marayo.',
  Khilaaf: 'Murannada, cidda ku lug leh, iyo waxa aad rajaynayso.',
  Kale: 'Maxaa dhacay, goorma, maxaad u baahan tahay, iyo qiyaasta kharashka.',
};
const STATUS: Record<string, [string, string]> = {
  cusub: ['Waa la helay', 'Codsigaaga wuxuu sugayaa in la eego.'],
  'la eegayaa': ['La eegayaa', 'Xubin guddi ayaa eegaysa codsigaaga.'],
  'la ansixiyay': ['Waa la ansixiyay', 'Guddigu wuu ansixiyay. Waxaa laguula soo xiriiri doonaa sida caawimaadda loo bixinayo.'],
  'la caawiyay': ['Waa la caawiyay', 'Caawimaadda waa la bixiyay. Alle ha fududeeyo.'],
  'la diiday': ['Lama aqbalin', 'Guddigu ma aqbalin codsigan hadda. Wixii su’aal ah, nala soo xiriir.'],
  'la xiray': ['La xiray', 'Codsigan waa la xiray.'],
};
const STEPS = ['Nooca', 'Xaaladda', 'Xiriirka', 'Hubi'];
const blank = { category: '', urgency: 'caadi' as 'caadi' | 'degdeg', description: '', household: '', village: '', district: '',
  forOther: false, subject: '', relation: '', name: '', phone: '', pref: 'wac' as 'wac' | 'whatsapp' | 'sms', email: '', consent: false };

export default function Help() {
  const [mode, setMode] = useState<'codso' | 'xaalad'>('codso');
  return (
    <Screen top>
      <View style={{ gap: 6 }}>
        <Txt v="eyebrow">Adeegga bulshada</Txt>
        <Txt v="display">Ma u baahan tahay caawimaad?</Txt>
        <Txt>Guddiga ayaa eegaya codsi kasta. Go’aankana waxaa lagu sheegayaa sababtiisa. Xogtaadu waa qarsoodi.</Txt>
      </View>
      <Segmented options={[['codso', 'Codso'], ['xaalad', 'Eeg codsi hore']]} value={mode} onChange={setMode} />
      {mode === 'codso' ? <Wizard /> : <StatusCheck />}
    </Screen>
  );
}

/* ------------------------------------------------------------- wizard */
function Wizard() {
  const t = useTheme();
  const [s, setS] = useState({ ...blank });
  const [step, setStep] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ref, setRef] = useState<string | null>(null);
  const set = (p: Partial<typeof blank>) => { setS((x) => ({ ...x, ...p })); setErr(null); };

  const check = () => {
    if (step === 0 && !s.category) return 'Dooro nooca caawimaadda aad u baahan tahay.';
    if (step === 1) {
      if (s.description.trim().length < 10) return 'Wax yar ka sheeg xaaladda (ugu yaraan 10 xaraf).';
      if (s.household && !(Number.isInteger(Number(s.household)) && Number(s.household) >= 1 && Number(s.household) <= 100)) return 'Tirada qoysku waa inay noqotaa 1 ilaa 100.';
    }
    if (step === 2) {
      if (s.forOther && s.subject.trim().length < 2) return 'Geli magaca qofka caawimaadda u baahan.';
      if (s.name.trim().length < 2) return 'Geli magacaaga.';
      const d = digits(s.phone);
      if (d.length < 7 || d.length > 15) return 'Geli taleefan sax ah (7–15 lambar).';
      if (s.email.trim() && !isEmail(s.email)) return 'Iimaylku sax ma aha — sax ama ka tag madhan.';
    }
    if (step === 3 && !s.consent) return 'Fadlan calaamadee oggolaanshaha.';
    return null;
  };
  const next = async () => {
    const e = check();
    if (e) { tap('warning'); setErr(e); return; }
    if (step < 3) { tap(); setStep(step + 1); return; }
    setBusy(true);
    const { data, error } = await supabase.rpc('submit_help_request', {
      p_full_name: s.name.trim(), p_phone: s.phone.trim(), p_village: s.village.trim(), p_district: s.district.trim(),
      p_category: s.category, p_urgency: s.urgency, p_household_size: s.household ? Number(s.household) : null,
      p_description: s.description.trim(), p_for_someone_else: s.forOther, p_consent: s.consent,
      p_subject_name: s.forOther ? s.subject.trim() : null, p_relation: s.forOther ? (s.relation.trim() || null) : null,
      p_contact_pref: s.pref, p_email: s.email.trim() || null,
    });
    setBusy(false);
    if (error) { tap('warning'); setErr(friendly(error, 'Codsiga lama diri karin. Hubi xogta oo isku day mar kale.')); return; }
    tap('success');
    setRef(String(data));
  };

  if (ref) return <Receipt refCode={ref} s={s} onAgain={() => { setRef(null); setS({ ...blank }); setStep(0); }} />;

  return (
    <View style={{ gap: Space.xl }}>
      {/* progress */}
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {STEPS.map((l, i) => (
          <Pressable key={l} disabled={i >= step} onPress={() => setStep(i)} style={{ flex: 1, gap: 6 }} accessibilityLabel={`Tallaabada ${i + 1}: ${l}`}>
            <View style={{ height: 4, borderRadius: 2, backgroundColor: i <= step ? t.pri : t.line2 }} />
            <Text style={{ fontSize: 12, fontWeight: i === step ? '800' : '600', color: i <= step ? t.ink : t.muted }}>{i + 1}. {l}</Text>
          </Pressable>
        ))}
      </View>

      <Animated.View key={step} entering={FadeInRight.duration(260)} style={{ gap: Space.lg }}>
        {step === 0 ? (
          <>
            <Txt v="h2">Maxaad u baahan tahay?</Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {CATS.map(([name, hint, icon]) => {
                const on = s.category === name;
                return (
                  <Pressable key={name} onPress={() => { tap(); set({ category: name }); }} accessibilityRole="radio" accessibilityState={{ selected: on }}
                    style={{ width: '31.5%', minHeight: 104, padding: 12, gap: 6, borderRadius: Radius.md, borderWidth: on ? 2 : 1, borderColor: on ? t.pri : t.line2, backgroundColor: on ? t.priTint : t.surface }}>
                    <View style={{ width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.pri : t.priSoft }}>
                      <Icon name={icon} size={18} color={on ? t.onPri : t.pri} />
                    </View>
                    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 13.5, fontWeight: '800', color: t.ink }}>{name}</Text>
                    <Text numberOfLines={2} style={{ fontSize: 11.5, color: t.muted }}>{hint}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Txt v="label">Intee bay degdeg tahay?</Txt>
            <Segmented options={[['caadi', 'Caadi'], ['degdeg', 'Degdeg']]} value={s.urgency} onChange={(v) => set({ urgency: v })} />
            <Txt v="small" color={s.urgency === 'degdeg' ? t.bad : t.muted}>
              {s.urgency === 'degdeg' ? 'Degdeg: nolol, caafimaad ama hoy khatar ku jira, aas, ama wax aan sugi karin dhowr maalmood.' : 'Caadi: baahi run ah oo sugi karta toddobaad gudihiis.'}
            </Txt>
          </>
        ) : step === 1 ? (
          <>
            <Txt v="h2">Xaaladda</Txt>
            <View style={{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: Radius.md, backgroundColor: t.priSoft }}>
              <Icon name="sparkle" size={18} color={t.pri} />
              <Text style={{ flex: 1, color: t.ink2, fontSize: 13.5, lineHeight: 19 }}><Text style={{ fontWeight: '800' }}>{s.category}: </Text>{PROMPTS[s.category] || PROMPTS.Kale}</Text>
            </View>
            <Field label="Sharax" multiline value={s.description} onChangeText={(v) => set({ description: v })} maxLength={3000}
              placeholder="Maxaa dhacay? Maxaad u baahan tahay?" hint={`${s.description.length} / 3000`} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}><Field label="Tuulada" optional value={s.village} onChangeText={(v) => set({ village: v })} placeholder="Buurtinle" /></View>
              <View style={{ flex: 1 }}><Field label="Gobolka" optional value={s.district} onChangeText={(v) => set({ district: v })} placeholder="Nugaal" /></View>
            </View>
            <Field label="Imisa qof ayaa qoyska ku jira?" optional keyboardType="number-pad" value={s.household} onChangeText={(v) => set({ household: v })} placeholder="6" />
          </>
        ) : step === 2 ? (
          <>
            <Txt v="h2">Xiriirka</Txt>
            <Segmented options={[['self', 'Naftayda'], ['other', 'Qof kale']]} value={s.forOther ? 'other' : 'self'} onChange={(v) => set({ forOther: v === 'other' })} />
            {s.forOther ? (
              <View style={{ gap: 12, padding: 14, borderRadius: Radius.md, borderWidth: 1, borderStyle: 'dashed', borderColor: t.pri, backgroundColor: t.priTint }}>
                <Field label="Magaca qofka caawimaadda u baahan" value={s.subject} onChangeText={(v) => set({ subject: v })} />
                <Field label="Xiriirkiina" optional value={s.relation} onChangeText={(v) => set({ relation: v })} placeholder="Hooyaday, deris…" />
                <Txt v="small">Adiga ayaa lagu soo wacayaa. Hubi in qofku oggol yahay.</Txt>
              </View>
            ) : null}
            <Field label={s.forOther ? 'Magacaaga (codsadaha)' : 'Magacaaga'} value={s.name} onChangeText={(v) => set({ name: v })} autoComplete="name" />
            <Field label="Taleefankaaga" value={s.phone} onChangeText={(v) => set({ phone: v })} keyboardType="phone-pad" autoComplete="tel" placeholder="61 xxx xxxx"
              hint="4-ta lambar ee dambe ayaad ku eegaysaa xaaladda" />
            <Txt v="label">Habka aad door bidayso</Txt>
            <Segmented options={[['wac', 'Wac'], ['whatsapp', 'WhatsApp'], ['sms', 'SMS']]} value={s.pref} onChange={(v) => set({ pref: v })} />
            <Field label="Iimaylkaaga" optional value={s.email} onChangeText={(v) => set({ email: v })} keyboardType="email-address" autoCapitalize="none"
              hint="Waxaad helaysaa xaqiijin iyo ogeysiis marka go’aan la gaaro" />
          </>
        ) : (
          <>
            <Txt v="h2">Hubi oo dir</Txt>
            <Txt>Sidan oo kale ayuu guddigu u arkayaa codsigaaga.</Txt>
            <Summary s={s} onEdit={setStep} />
            <Card pad={14} style={{ backgroundColor: t.surface2 }}>
              <Check value={s.consent} onChange={(v) => set({ consent: v })}
                label="Waxaan oggolahay in guddiga Fiqi Group ay akhriyaan xogtan, ila soo xiriiraan, oo ay u isticmaalaan go’aanka caawimaadda oo keliya." />
            </Card>
          </>
        )}
      </Animated.View>

      {err ? <Notice tone="bad" text={err} /> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {step > 0 ? <Button title="Dib" kind="secondary" icon="back" full={false} onPress={() => setStep(step - 1)} /> : null}
        <Button title={step < 3 ? 'Sii wad' : 'Dir codsiga'} icon={step < 3 ? 'arrow' : 'send'} loading={busy} style={{ flex: 1 }} onPress={next} haptic="medium" />
      </View>
    </View>
  );
}

function Summary({ s, onEdit }: { s: typeof blank; onEdit?: (i: number) => void }) {
  const t = useTheme();
  const sec = (title: string, i: number, rows: [string, string][]) => (
    <Card pad={14}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
        <Txt v="eyebrow">{title}</Txt>
        {onEdit ? <Pressable onPress={() => onEdit(i)} hitSlop={8}><Text style={{ color: t.pri, fontWeight: '700', fontSize: 13.5 }}>Wax ka beddel</Text></Pressable> : null}
      </View>
      {rows.map(([k, v]) => <KV key={k} k={k} v={v || '—'} />)}
    </Card>
  );
  return (
    <View style={{ gap: 10 }}>
      {sec('Nooca', 0, [['Caawimaadda', s.category], ['Degdeg', s.urgency === 'degdeg' ? 'Degdeg' : 'Caadi']])}
      {sec('Xaaladda', 1, [['Sharaxaadda', s.description.trim()], ['Goobta', [s.village, s.district].map((x) => x.trim()).filter(Boolean).join(', ')], ['Qoyska', s.household ? `${s.household} qof` : '']])}
      {sec('Xiriirka', 2, [['Loo codsaday', s.forOther ? `${s.subject.trim()}${s.relation.trim() ? ` (${s.relation.trim()})` : ''}` : 'Naftayda'],
        ['Codsadaha', s.name.trim()], ['Taleefan', s.phone.trim()], ['Habka', { wac: 'Wac', whatsapp: 'WhatsApp', sms: 'SMS' }[s.pref]], ['Iimayl', s.email.trim()]])}
    </View>
  );
}

function Receipt({ refCode, s, onAgain }: { refCode: string; s: typeof blank; onAgain: () => void }) {
  const t = useTheme();
  const toast = useToast();
  const last4 = digits(s.phone).slice(-4);
  return (
    <View style={{ gap: Space.lg }}>
      <Animated.View entering={ZoomIn.springify()} style={{ alignItems: 'center', gap: 12 }}>
        <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: t.pri, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="check" size={36} color={t.onPri} width={2.6} />
        </View>
        <Txt v="h1" center>Codsigaaga waa la helay</Txt>
        <Txt center>{s.urgency === 'degdeg' ? 'Waxaa loo calaamadeeyay degdeg — xubin guddi ayaa kula soo xiriiraysa sida ugu dhakhsaha badan.' : 'Xubin guddi ayaa eegaysa oo kula soo xiriiraysa, inta badan toddobaad gudihiis.'}</Txt>
      </Animated.View>
      <Pressable onPress={async () => { await Clipboard.setStringAsync(refCode); toast('Tixraaca waa la koobiyeeyay'); }}
        style={{ alignSelf: 'center', alignItems: 'center', paddingVertical: 16, paddingHorizontal: 30, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', borderColor: t.pri, backgroundColor: t.priTint }}>
        <Txt v="eyebrow">Tixraacaaga · riix si aad u koobiyeyso</Txt>
        <Text style={{ fontSize: 34, fontWeight: '800', letterSpacing: 2, color: t.ink, marginTop: 4, fontVariant: ['tabular-nums'] }}>{refCode}</Text>
      </Pressable>
      <Txt v="small" center>Hayso tixraacan. Xaaladda waxaad ku eegi kartaa tixraaca iyo 4-ta lambar ee dambe ee taleefankaaga ({last4}).{s.email ? ' Xaqiijin ayaa loo diray iimaylkaaga.' : ''}</Txt>
      <Button title="Kaydi / wadaag tixraaca" icon="share" kind="secondary" onPress={() => Share.share({ message: `Tixraaca codsigayga Fiqi Group: ${refCode}` })} />
      <Button title="Codsi kale" kind="ghost" onPress={onAgain} />
    </View>
  );
}

/* --------------------------------------------------------------- status */
function StatusCheck() {
  const t = useTheme();
  const [ref, setRef] = useState('');
  const [last4, setLast4] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [r, setR] = useState<{ status: string; category: string; created_at: string; updated_at: string } | null>(null);
  const look = async () => {
    const code = ref.trim().toUpperCase();
    if (!/^CC-[A-F0-9]{6}$/.test(code) || digits(last4).length !== 4) { setErr('Geli tixraac sax ah (CC-XXXXXX) iyo 4 lambar.'); return; }
    setBusy(true); setErr(null);
    const { data, error } = await supabase.rpc('help_status', { p_ref: code, p_phone_last4: digits(last4) });
    setBusy(false);
    if (error || !data?.length) { setR(null); setErr(error ? friendly(error) : 'Codsi lagama helin tixraacan iyo lambarradan.'); return; }
    tap('success'); setR(data[0]);
  };
  const order = ['cusub', 'la eegayaa', 'la ansixiyay', 'la caawiyay'];
  const at = r ? order.indexOf(r.status) : -1;
  return (
    <View style={{ gap: Space.lg }}>
      <Card pad={0} style={{ overflow: 'hidden' }}>
        <Image source={require('@/assets/images/photos/sugitaan-gargaar.webp')} style={{ width: '100%', height: 130 }} contentFit="cover" />
        <View style={{ padding: 14, gap: 4 }}>
          <Txt v="h3">Ka eeg xaaladda codsigaaga</Txt>
          <Txt v="small">Geli tixraaca aad heshay iyo 4-ta lambar ee ugu dambeeya taleefankaaga.</Txt>
        </View>
      </Card>
      <Field label="Tixraaca" value={ref} onChangeText={setRef} autoCapitalize="characters" placeholder="CC-XXXXXX" maxLength={9} />
      <Field label="4-ta lambar ee dambe" value={last4} onChangeText={setLast4} keyboardType="number-pad" placeholder="1234" maxLength={4} />
      {err ? <Notice tone="bad" text={err} /> : null}
      <Button title="Eeg xaaladda" icon="search" loading={busy} onPress={look} />
      {r ? (
        <Card>
          <Txt v="h2" color={r.status === 'la diiday' ? t.bad : t.ink}>{STATUS[r.status]?.[0] || r.status}</Txt>
          <Txt style={{ marginTop: 4 }}>{STATUS[r.status]?.[1]}</Txt>
          {at >= 0 ? (
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 14 }}>
              {order.map((x, i) => (
                <View key={x} style={{ flex: 1, gap: 6 }}>
                  <View style={{ height: 4, borderRadius: 2, backgroundColor: i <= at ? t.pri : t.line2 }} />
                  <Text style={{ fontSize: 11, color: i <= at ? t.ink : t.muted, fontWeight: i <= at ? '700' : '500' }}>{STATUS[x][0]}</Text>
                </View>
              ))}
            </View>
          ) : null}
          <Txt v="small" style={{ marginTop: 12 }}>{r.category} · la diray {soDate(r.created_at)} · la cusboonaysiiyay {soDate(r.updated_at)}</Txt>
        </Card>
      ) : null}
      <Pressable onPress={() => Linking.openURL('tel:+252907796952')} style={{ alignSelf: 'center', flexDirection: 'row', gap: 8, alignItems: 'center', padding: 8 }}>
        <Icon name="phone" size={16} color={t.bad} />
        <Text style={{ color: t.bad, fontWeight: '700' }}>Nolol khatar ku jirta? Wac isla markiiba</Text>
      </Pressable>
    </View>
  );
}
