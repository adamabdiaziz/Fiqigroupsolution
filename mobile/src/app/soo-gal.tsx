/**
 * Soo gal — one sign-in for everyone with an account. What happens next
 * depends on the role the database holds for that email:
 *   maamule / xisaabiye / guddi  → the staff workspace (after the 6-digit code)
 *   xubin                        → back to the public app, with "Aniga" showing
 *                                  their gifts and membership
 */
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Radius } from '@/constants/theme';
import { SITE } from '@/lib/config';
import { can, useSession } from '@/lib/session';
import { friendly, supabase } from '@/lib/supabase';
import { Icon } from '@/ui/icon';
import { Button, Check, Field, Notice, Screen, tap, Txt, useTheme } from '@/ui/kit';
import { useToast } from '@/ui/toast';

export default function SignInScreen() {
  const { ready, session, needsCode, profile } = useSession();
  const toast = useToast();
  // Once signed in (and verified), go where this role belongs.
  useEffect(() => {
    if (!ready || !session || needsCode || !profile) return;
    if (can.staff(profile)) { toast(`Ku soo dhawoow, ${profile.full_name.split(' ')[0]}`); router.replace('/maamul'); }
    else { toast('Waad soo gashay'); router.replace('/aniga'); }
  }, [ready, session, needsCode, profile, toast]);
  return session && needsCode ? <Code /> : <SignIn />;
}

function Hero({ title, text }: { title: string; text: string }) {
  return (
    <View style={{ borderRadius: Radius.xl, overflow: 'hidden', height: 220 }}>
      <Image source={require('@/assets/images/photos/about.webp')} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} contentFit="cover" />
      <LinearGradient colors={['rgba(14,28,23,0.3)', 'rgba(14,28,23,0.94)']} style={{ position: 'absolute', inset: 0 }} />
      <View style={{ flex: 1, justifyContent: 'flex-end', padding: 20, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="shield" size={18} color="#FFC14D" />
          <Text style={{ color: '#FFC14D', fontSize: 11.5, fontWeight: '800', letterSpacing: 1.4, textTransform: 'uppercase' }}>Akoonka Fiqi Group</Text>
        </View>
        <Text style={{ color: '#fff', fontFamily: 'Spectral_600SemiBold', fontSize: 28 }}>{title}</Text>
        <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 14, lineHeight: 20 }}>{text}</Text>
      </View>
    </View>
  );
}

type Mode = 'login' | 'signup' | 'forgot' | 'check';

/** Length is what makes a password strong (NIST 800-63B); 12 is the floor, as on the website. */
function strength(pw: string): [number, string] {
  const p = pw.toLowerCase();
  if (!pw) return [0, 'Ugu yaraan 12 xaraf. Weedh dheer oo aad xasuusan karto ayaa ugu adag.'];
  if (['password', 'qwerty', '123456', 'fiqigroup', 'soomaaliya', 'somalia'].some((c) => p.includes(c)) && pw.length < 18) return [1, 'Furahan waa mid caan ah — dooro mid kale.'];
  if (pw.length < 12) return [1, `Weli ${12 - pw.length} xaraf ayaa ka dhiman.`];
  if (pw.length < 16) return [2, 'Waa la aqbali karaa.'];
  if (pw.length < 20) return [3, 'Wanaagsan.'];
  return [4, 'Aad u adag.'];
}

function SignIn() {
  const t = useTheme();
  const { signIn } = useSession();
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const to = (m: Mode) => { tap(); setErr(null); setOk(null); setMode(m); };
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const [lvl, hint] = strength(pw);

  const login = async () => {
    if (!email.trim() || !pw) return setErr('Geli iimaylka iyo furaha.');
    setBusy(true); setErr(null);
    const e = await signIn(email, pw);
    setBusy(false);
    if (e && /confirm/i.test(e)) { tap('warning'); setMode('check'); setOk(null); return; }
    if (e) { tap('warning'); setErr(e); } else tap('success');
  };
  const signup = async () => {
    if (name.trim().length < 2) return setErr('Geli magacaaga.');
    if (!validEmail) return setErr('Geli iimayl sax ah.');
    if (phone && phone.replace(/\D/g, '').length < 7) return setErr('Taleefanku sax ma aha — sax ama ka tag madhan.');
    if (lvl < 2) return setErr(hint);
    if (!consent) return setErr('Fadlan aqbal siyaasadda asturnaanta.');
    setBusy(true); setErr(null);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(), password: pw,
      options: { data: { full_name: name.trim(), phone: phone.trim() || null }, emailRedirectTo: `${SITE}/maamulka.html` },
    });
    setBusy(false);
    if (error) { tap('warning'); return setErr(/rate|many/i.test(error.message) ? 'Codsiyo badan. Sug dhowr daqiiqo.' : /password/i.test(error.message) ? 'Furahan lama aqbalin — dooro mid dheer.' : friendly(error, 'Akoonka lama samayn karin. Isku day mar kale.')); }
    tap('success');
    if (data.session) return; // confirmation switched off: the session effect routes onward
    setMode('check');
  };
  const forgot = async () => {
    if (!validEmail) return setErr('Geli iimayl sax ah.');
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${SITE}/furaha.html` });
    setBusy(false);
    if (error && /rate|many/i.test(error.message)) return setErr('Codsiyo badan. Sug dhowr daqiiqo.');
    // Same answer whether or not the address has an account.
    setOk(`Haddii akoon ku xiran yahay ${email.trim()}, xiriir aad ku dooranayso furo cusub ayaa hadda loo diray.`);
  };
  const resend = async () => {
    setBusy(true);
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: `${SITE}/maamulka.html` } });
    setBusy(false);
    if (error) setErr(/rate|many|seconds/i.test(error.message) ? 'Sug hal daqiiqo ka hor intaadan mar kale codsan.' : 'Lama diri karin.');
    else setOk('Waa la diray. Eeg sanduuqaaga (iyo Spam).');
  };

  if (mode === 'check') {
    return (
      <Screen>
        <Animated.View entering={FadeInDown} style={{ alignItems: 'center', gap: 14, paddingTop: 30 }}>
          <LinearGradient colors={['#12B76A', '#05603F']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 84, height: 84, borderRadius: 28, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="mail" size={38} color="#fff" width={1.8} />
          </LinearGradient>
          <Txt v="h1" center>Eeg iimaylkaaga</Txt>
          <Txt center>Xiriir xaqiijin ah ayaan u dirnay {email.trim()}. Riix si akoonkaagu u furmo, kadibna halkan ku soo gal.</Txt>
        </Animated.View>
        {ok ? <Notice tone="ok" text={ok} /> : null}
        {err ? <Notice tone="bad" text={err} /> : null}
        <Button title="Mar kale ii soo dir" kind="secondary" icon="refresh" loading={busy} onPress={resend} />
        <Button title="Soo gal" icon="lock" onPress={() => to('login')} />
        <Txt v="small" center>Ma arkin? Eeg galka Spam. Email-ku wuxuu ka imanayaa ogeysiis@fiqigroup.org.</Txt>
      </Screen>
    );
  }

  return (
    <Screen>
      <Animated.View entering={FadeInDown.duration(400)}>
        <Hero title={mode === 'signup' ? 'Samee akoon' : mode === 'forgot' ? 'Furo cusub' : 'Soo gal'}
          text={mode === 'signup' ? 'Tabarucyadaada, rasiidyadaada iyo xubinnimadaada — meel keliya. Bilaash.'
            : mode === 'forgot' ? 'Geli iimaylkaaga — xiriir aad ku dooranayso furo cusub ayaan kuu soo diraynaa.'
            : 'Xubnaha: tabarucyadaada iyo xubinnimadaada. Shaqaalaha: ansixinta, codsiyada iyo wada-hadallada.'} />
      </Animated.View>
      {mode !== 'forgot' ? (
        <View style={{ flexDirection: 'row', backgroundColor: t.surface3, borderRadius: 14, padding: 4, gap: 4 }}>
          {([['login', 'Soo gal'], ['signup', 'Samee akoon']] as const).map(([m, l]) => (
            <Pressable key={m} onPress={() => to(m)} style={{ flex: 1, minHeight: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: mode === m ? t.surface : 'transparent' }}>
              <Text style={{ fontWeight: mode === m ? '800' : '600', color: mode === m ? t.ink : t.muted }}>{l}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {mode === 'signup' ? <Field label="Magacaaga oo dhan" value={name} onChangeText={setName} autoComplete="name" textContentType="name" /> : null}
      <Field label="Iimaylka" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType={mode === 'signup' ? 'emailAddress' : 'username'} />
      {mode === 'signup' ? <Field label="Taleefan" optional value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" placeholder="61 xxx xxxx" /> : null}
      {mode !== 'forgot' ? (
        <View style={{ gap: 8 }}>
          <View>
            <Field label={mode === 'signup' ? 'Furo sir ah' : 'Furaha'} value={pw} onChangeText={setPw} secureTextEntry={!show}
              autoComplete={mode === 'signup' ? 'new-password' : 'password'} textContentType={mode === 'signup' ? 'newPassword' : 'password'}
              onSubmitEditing={mode === 'login' ? login : undefined} returnKeyType={mode === 'login' ? 'go' : 'next'} />
            <Text onPress={() => setShow((v) => !v)} style={{ position: 'absolute', right: 14, top: 40, color: t.pri, fontWeight: '700', fontSize: 13 }}>{show ? 'Qari' : 'Muuji'}</Text>
          </View>
          {mode === 'signup' ? (
            <>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                {[1, 2, 3, 4].map((n) => <View key={n} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: n <= lvl ? ['#F04438', '#F5A524', '#12B76A', '#067647'][lvl - 1] : t.line2 }} />)}
              </View>
              <Txt v="small">{hint}</Txt>
            </>
          ) : (
            <Text onPress={() => to('forgot')} style={{ alignSelf: 'flex-end', color: t.pri, fontWeight: '700', fontSize: 13.5, paddingVertical: 4 }}>Furaha ma ilaawday?</Text>
          )}
        </View>
      ) : null}
      {mode === 'signup' ? <Check value={consent} onChange={setConsent} label="Waan aqbalay siyaasadda asturnaanta ee Fiqi Group." /> : null}

      {err ? <Notice tone="bad" text={err} /> : null}
      {ok ? <Notice tone="ok" text={ok} /> : null}
      {mode === 'login' ? <Button title="Soo gal" icon="lock" loading={busy} onPress={login} /> : null}
      {mode === 'signup' ? <Button title="Samee akoon" icon="user" loading={busy} onPress={signup} haptic="medium" /> : null}
      {mode === 'forgot' ? (
        <>
          <Button title="Ii soo dir xiriirka" icon="send" loading={busy} onPress={forgot} />
          <Button title="Ku noqo soo galka" kind="ghost" onPress={() => to('login')} />
        </>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: Radius.md, backgroundColor: t.surface2 }}>
        <Icon name="shield" size={17} color={t.muted} />
        <Txt v="small" style={{ flex: 1 }}>Akoon cusub waa xubin. Shaqaalaha (guddi, xisaabiye, maamule) waxaa doorka siiya maamulaha oo keliya.</Txt>
      </View>
    </Screen>
  );
}

function Code() {
  const t = useTheme();
  const { verify, signOut } = useSession();
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const go = async (c = code) => {
    if (c.replace(/\D/g, '').length !== 6) return setErr('Geli 6-da lambar.');
    setBusy(true); setErr(null);
    const e = await verify(c);
    setBusy(false);
    if (e) { tap('warning'); setErr(e); setCode(''); } else tap('success');
  };
  return (
    <Screen>
      <Hero title="Xaqiijinta labaad" text="Fur barnaamijka xaqiijinta (Google ama Microsoft Authenticator) oo geli 6-da lambar ee Fiqi Group." />
      <Pressable onPress={() => input.current?.focus()} accessibilityLabel="Geli koodhka" style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
        {Array.from({ length: 6 }).map((_, i) => (
          <View key={i} style={{ width: 46, height: 58, borderRadius: 14, borderWidth: 1.5, borderColor: i === code.length ? t.pri : t.line2, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 26, fontWeight: '800', color: t.ink }}>{code[i] || ''}</Text>
          </View>
        ))}
      </Pressable>
      <TextInput ref={input} value={code} onChangeText={(v) => { const d = v.replace(/\D/g, '').slice(0, 6); setCode(d); setErr(null); if (d.length === 6) go(d); }}
        keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} autoFocus accessibilityLabel="Koodhka 6-da lambar"
        style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
      <Text style={{ textAlign: 'center', color: t.muted, fontSize: 13 }}>Koodhku wuxuu isbeddelaa 30-kii ilbiriqsi.</Text>
      {err ? <Notice tone="bad" text={err} /> : null}
      <Button title="Xaqiiji" icon="shield" loading={busy} onPress={() => go()} />
      <Button title="Ka bax" kind="ghost" onPress={signOut} />
    </Screen>
  );
}
