# Recovery verification
- Original 6.7.1 Windows release manifest: all 3,155 recorded files verified using SHA-256.
- All Windows backend files, release UI files and Android APK assets were copied directly and compared with the originals.
- Both editable React TypeScript projects passed type checking and Vite production builds.
- Every rebuilt desktop dist file matched the original release byte-for-byte.
- The rebuilt paired Android CSS and embedded journal JavaScript matched exactly.
- The reconstructed native Java project compiled with the Android 35 SDK and Eclipse Java compiler, with warnings only. It is not the recovered original Java source and has not been validated on a physical phone.
- The staging script produced a 3,155-file Windows payload that passed the original upgrade integrity checker.
- The Android packaging helpers generated an unsigned version 6.7.1 APK (versionCode 26), with the exact original DEX and chart assets. ZIP integrity and APK metadata were verified.
- No signing key, journal data or credentials were included. Native execution, Windows installation, broker access, and live TradingView connectivity were not tested in this recovery turn.
