# Fiqi Group — mobile app (Expo)

The Fiqi Group community app for Android and iOS. It uses the **same Supabase
database** as the website (fiqigroup.vercel.app), with the same Row Level
Security, so every rule about money, privacy and two-person approval applies
here too.

## What's in it

| Tab / screen | What it does |
|---|---|
| **Hoyga** | Live totals (in / out / balance), open campaigns, recent gifts, help, ways to take part, campaign news |
| **Ololeyaasha** | Every published campaign, with search and filters (open, near goal, closed) |
| Campaign page | Cover, progress and milestones, "what your gift does", supporters, spending (with who approved it), news, share, follow by email, sticky donate bar |
| Tabaruc | WaafiPay (EVC Plus / Zaad / Sahal) with PIN prompt and live status, giving in someone's name (xus / sharaf); while online payments are off, the organisation's numbers to copy and a WhatsApp message for the reference |
| **Caawimaad** | The 4-step help request with a review screen, a reference receipt, and the status check |
| **Ka qayb** | Give, volunteer, zakat, follow the news, contact |
| Zakat | Calculator (nisab from Dejinta, or today's gold price) → zakat-eligible campaigns |
| Mutadawac | Volunteer sign-up |
| Rasiid | A donor's receipt |
| **Portal** | Staff sign-in with 2-step code; expenses to approve or refuse; help requests (start review, decide with a reason, record help, close, case notes); new volunteers. Everything else stays on the full web portal. |

Design: Spectral serif headings, the Fiqi Group palette with its own dark
mode, monochrome line icons (the same drawings as the website), soft motion
(springs, fades, a parallax cover, animated progress bars), and haptic feedback.

## Run it

```sh
cd mobile
npm install
npx expo start          # then scan the QR code with Expo Go, or press a / i / w
```

Checks before shipping:

```sh
npx tsc --noEmit
npx eslint src
npx expo-doctor
```

## Build for the stores (Expo Application Services)

```sh
npx eas-cli@latest login
npx eas-cli@latest build --profile preview --platform android   # an installable APK for testing
npx eas-cli@latest build --profile production --platform all    # store builds
npx eas-cli@latest submit --platform android                    # Play Store
```

Identifiers are `org.fiqigroup.app` (Android package and iOS bundle id), set in
`app.json`. Publishing needs a Google Play developer account ($25 once) and,
for iOS, an Apple Developer account ($99 a year).

## Configuration

`src/lib/config.ts` holds the Supabase URL and the **public** anon key, the
same ones the website ships. They can be overridden with
`EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY`. Never put the
service-role key or any secret in the app.

## Layout

```
src/app/          screens (Expo Router — every file is a route)
src/components/   campaign card, gift row, count-up, live dot
src/ui/           design system: kit (text, buttons, cards, fields…), icons, toast
src/lib/          supabase client, public data, staff data, session, formatting
src/constants/    colours, type, spacing, motion
assets/images/    app icon, splash, brand photos (CC0 photos credited in ../assets/img/CREDITS.md)
```
