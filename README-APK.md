# WeekMenu Helper v6.15 — Android APK Project (Capacitor)

Dit project verpakt de volledige WeekMenu Helper app (9 hoofdcategorieën, 24 subcategorieën, 28 supermarkten, 16 recepten, voorraad-check pop-up, boodschappenlijst en kookmodus) als **échte Android-app** via Capacitor.

## Route 1: Zonder iets te installeren (GitHub Actions — snelst)
1. Maak een gratis repository aan op **GitHub**.
2. Upload alle bestanden en mappen uit dit ZIP-pakket (inclusief de verborgen map `.github/workflows/build-apk.yml`) naar je repository.
3. Ga op GitHub naar het tabblad **Actions** → klik op **Build Android APK** → **Run workflow** (of wacht tot de automatische run bij push klaar is).
4. Zodra de build groen is (~2 minuten), download je onder **Artifacts** het bestand **`WeekMenu-Helper-debug.apk`**.
5. Zet de `.apk` op je Android-telefoon, tik erop en sta *Installeren van onbekende bronnen* toe.

## Route 2: Lokaal op je eigen pc (Android Studio)
Zorg dat **Node.js (LTS)** en **Android Studio** zijn geïnstalleerd:
```bash
npm install
npx cap add android
npx cap sync android
npx cap open android
```
In Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

## Later naar de Google Play Store
In Android Studio kies je **Build → Generate Signed Bundle / APK → Android App Bundle (`.aab`)** in plaats van `.apk`. Dat `.aab`-bestand upload je in de Google Play Console (eenmalig $25).
