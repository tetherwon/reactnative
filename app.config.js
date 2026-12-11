// 카카오 네이티브 앱 키. AdMob 앱 ID와 같은 성격의 '공개값'이라 여기에 직접 둔다.
//
// 이 값은 어차피 빌드 결과물에 평문으로 박힌다 — Android 는 strings.xml·매니페스트
// meta-data, iOS 는 Info.plist 와 URL scheme(kakao{앱키}). APK 를 풀면 누구나
// 꺼낼 수 있으므로 환경변수로 주입한다고 해서 덜 노출되는 게 아니다.
// 실제 방어는 키가 아니라 콘솔에 등록된 '패키지명 + 키 해시'(iOS 는 번들 ID)가
// 맡는다 — 키만 복사해 다른 앱에 넣어도 키 해시가 달라 로그인이 거부된다.
// ⚠️ 진짜 비밀은 REST API 키·client_secret·Admin 키다. 그건 서버 전용이고
//    절대 이 파일에 오면 안 된다.
//
// env 로 덮어쓸 수는 있게 두되 폴백을 둔다. 예전엔 폴백 없이 env 만 봤는데,
// 카카오 SDK 는 로그인 버튼이 아니라 네이티브 모듈이 만들어질 때(=앱 시작 시)
// 초기화되므로 키가 빈 채로 빌드되면 아이콘을 누르는 즉시 앱이 죽는다.
// EAS 환경변수 하나 빠뜨린 것이 '설치는 되는데 켜자마자 튕기는 APK'가 됐다.
// trim 후 판단한다 — EAS 에 공백만 든 값이 들어가 있어도 폴백이 이겨야 한다.
// ('' 는 falsy 라 저절로 넘어가지만 '  ' 는 truthy 여서 그대로 빌드에 실린다)
const KAKAO_NATIVE_APP_KEY =
  (process.env.KAKAO_NATIVE_APP_KEY || '').trim() || '6317baf1a08baaede008a929e4f1499f';

// 폴백이 있으니 정상적으로는 걸릴 일이 없다. 누가 폴백을 지우거나 빈 값으로
// 덮어썼을 때, 켜자마자 죽는 바이너리가 나가는 걸 막는 최후의 안전망이다.
if (['ios', 'android'].includes(process.env.EAS_BUILD_PLATFORM) && !KAKAO_NATIVE_APP_KEY.trim()) {
  throw new Error('KAKAO_NATIVE_APP_KEY 가 없습니다. EAS 빌드 환경에 카카오 네이티브 앱 키를 등록하세요.');
}

// AdMob 앱 ID (ca-app-pub-XXXX~YYYY, AdMob 콘솔 → 앱 설정).
// AdMob 앱 ID는 비밀값이 아니라 어차피 빌드된 앱에 그대로 박히는 공개값이므로
// 여기에 직접 등록한다(env로 덮어쓰기 가능). 이렇게 하면 EAS 환경변수를 깜빡
// 잊어 "Invalid application ID" 크래시로 심사 거절되던 위험이 원천 차단된다.
//
// ⚠️ iOS는 별도의 iOS용 AdMob 앱 ID가 필요하다. AdMob 콘솔에서 iOS 앱
// (번들 ID store.shoppinglog.app)을 따로 만들면 다른 ~접미사의 ID가 나온다.
// 안드로이드 앱 ID를 그대로 쓰면 GADApplicationIdentifier 가 이 번들과 매칭되지
// 않아 광고가 채워지지 않고, AdMob 정책 위반으로 계정이 제재될 수 있다.
// 그래서 iOS 빌드에서 ADMOB_IOS_APP_ID 가 없으면 빌드를 세워 실수로 안드로이드
// 값이 IPA 에 들어가는 걸 막는다(절차: docs/RELEASE.md).
const ADMOB_ANDROID_APP_ID =
  (process.env.ADMOB_ANDROID_APP_ID || 'ca-app-pub-1856287061134936~8519744143').trim();
const ADMOB_IOS_APP_ID = (process.env.ADMOB_IOS_APP_ID || '').trim();

// 광고 단위 ID(/)를 앱 ID(~) 자리에 넣으면 Android ContentProvider가
// JS 시작 전에 종료될 수 있다. 원격 빌드에서 값은 노출하지 않고 형식만 검사한다.
if (process.env.EAS_BUILD === 'true' && process.env.EAS_BUILD_PLATFORM === 'android' &&
    !/^ca-app-pub-\d{16}~\d{10}$/.test(ADMOB_ANDROID_APP_ID)) {
  throw new Error('ADMOB_ANDROID_APP_ID 형식이 잘못되었습니다. 광고 단위 ID(/)가 아닌 앱 ID(ca-app-pub-…~…)를 사용하세요.');
}

if (process.env.EAS_BUILD_PLATFORM === 'ios' && !ADMOB_IOS_APP_ID.trim()) {
  throw new Error(
    'ADMOB_IOS_APP_ID 가 없습니다. AdMob 콘솔에서 iOS 앱(번들 ID store.shoppinglog.app)을 ' +
      '만들어 앱 ID(ca-app-pub-…~…)를 받은 뒤 EAS 환경변수로 등록하세요: ' +
      'eas env:create --environment production --name ADMOB_IOS_APP_ID --value "ca-app-pub-…~…"',
  );
}

// 네이티브 구글 로그인(@react-native-google-signin/google-signin).
// GOOGLE_WEB_CLIENT_ID: 서버 GOOGLE_CLIENT_ID 와 같은 '웹' OAuth 클라이언트 ID. 이걸 SDK 에 주면
//   idToken 의 aud 가 이 값이 되어 서버가 그대로 검증한다. 공개값이라 비밀이 아니다.
//   안드로이드는 같은 구글 클라우드 프로젝트에 '안드로이드' OAuth 클라이언트(패키지명 +
//   업로드 키·플레이 앱 서명 키의 SHA-1)가 등록돼 있어야 한다. 없으면 DEVELOPER_ERROR →
//   앱이 브라우저 로그인으로 폴백한다(로그인이 막히지는 않는다).
// GOOGLE_IOS_URL_SCHEME: iOS OAuth 클라이언트의 '역순 클라이언트 ID'
//   (com.googleusercontent.apps.XXXX). 이 스킴 없이 iOS SDK 를 부르면 앱이 죽으므로,
//   값이 있을 때만 플러그인을 넣고 iOS 네이티브 구글 로그인을 켠다(없으면 브라우저 폴백).
const GOOGLE_WEB_CLIENT_ID = (process.env.GOOGLE_WEB_CLIENT_ID || '').trim();
const GOOGLE_IOS_URL_SCHEME = (process.env.GOOGLE_IOS_URL_SCHEME || '').trim();

// iOS 광고 SDK(Google Mobile Ads, 애드팝콘)는 IDFA 를 쓰기 위해 App Tracking
// Transparency 권한을 요청한다. Info.plist 에 이 문구가 없는데 SDK 가
// requestTrackingAuthorization 을 호출하면 iOS 가 앱을 즉시 종료시킨다.
const IOS_TRACKING_USAGE_DESCRIPTION =
  '맞춤 광고를 제공하고 광고 보상 적립을 정확히 처리하기 위해 기기 식별자를 사용합니다.';

// Firebase(FCM) 설정 파일. 퍼블릭 레포라 파일을 커밋하지 않고 EAS의 file 타입
// 환경변수(GOOGLE_SERVICES_JSON)로 경로를 주입한다. 미설정이면 로컬의
// google-services.json을 쓰고, 그것도 없으면 FCM 없이 빌드된다(네이티브 푸시 미동작).
const fs = require('fs');
const GOOGLE_SERVICES_JSON =
  process.env.GOOGLE_SERVICES_JSON ||
  (fs.existsSync('./google-services.json') ? './google-services.json' : '');

// 애드팝콘 오퍼월 매체 키 · 해시 키 (AdPopcorn 파트너스 대시보드 발급).
// EXPO_PUBLIC_ 접두사 — Android는 이 값을 여기(app.config.js, Node 시점)에서
// 읽어 plugins/withAdpopcorn.js로 AndroidManifest.xml meta-data에 주입하고,
// iOS는 별도 *_IOS 값을 Metro가 JS 번들에 인라인해 src/lib/adpopcorn.ts의
// setAppKey() 호출이 process.env.EXPO_PUBLIC_* 로 직접 읽는다. 두 플랫폼 다
// 결국 클라이언트(APK/IPA) 안에 평문으로 들어가는 값이라(매니페스트는 apktool로
// 누구나 추출 가능) EAS에는 sensitive가 아닌 plaintext로 등록해도 된다 —
// 절차: docs/RELEASE.md. 미설정이어도 오퍼월 카드가 안 열릴 뿐 앱 크래시는
// 없어 ADMOB_ANDROID_APP_ID와 달리 빌드를 막지 않는다.
const ADPOPCORN_APP_KEY = process.env.EXPO_PUBLIC_ADPOPCORN_APP_KEY || '';
const ADPOPCORN_HASH_KEY = process.env.EXPO_PUBLIC_ADPOPCORN_HASH_KEY || '';
const ADPOPCORN_APP_KEY_IOS = process.env.EXPO_PUBLIC_ADPOPCORN_APP_KEY_IOS || '';
const ADPOPCORN_HASH_KEY_IOS = process.env.EXPO_PUBLIC_ADPOPCORN_HASH_KEY_IOS || '';
const adpopcornKeysPresent = process.env.EAS_BUILD_PLATFORM === 'ios'
  ? !!(ADPOPCORN_APP_KEY_IOS && ADPOPCORN_HASH_KEY_IOS)
  : !!(ADPOPCORN_APP_KEY && ADPOPCORN_HASH_KEY);

// 키가 비면 오퍼월은 "아무 반응 없음"으로 조용히 실패한다 — 크래시가 없어서
// 빌드가 다 끝나고 실기기에서야 알게 된다. 빌드 로그에 크게 남긴다.
// (EAS 에서 값이 안 들어오면 eas.json 의 build.<profile>.environment 가
//  키를 등록한 environment 와 맞는지부터 확인할 것 — docs/RELEASE.md)
if (process.env.EAS_BUILD_PLATFORM && !adpopcornKeysPresent) {
  console.warn(
    '\n' +
      '='.repeat(72) +
      '\n⚠️  해당 플랫폼의 애드팝콘 앱키/해시키가 비어 있습니다. iOS는 *_IOS 변수를 확인하세요.\n' +
      '   이 빌드에서는 오퍼월이 열리지 않습니다(크래시는 없음).\n' +
      '   확인: eas env:list --environment production\n' +
      '   그래도 비어 있으면 eas.json 의 environment 설정을 확인하세요.\n' +
      '='.repeat(72) +
      '\n',
  );
}

module.exports = {
  expo: {
    name: '쇼핑로그',
    slug: 'webview',
    owner: 'shoppinglog',
    // 2.0.0: 네이티브 셸 리라이트(탭·로그인·홈·적립내역·마이는 RN 화면, 나머지는 /web 웹뷰).
    // 네이티브 로그인 SDK(구글·애플)가 추가됐고, 1.x 설치본에 OTA 로 섞여 들어가지 않도록 런타임을 분리한다.
    // 1.6.0: ATT, secure OAuth and iOS Expo push. Native rebuild required.
    // 1.5.0: 네이티브 변경 없음. 콜드 스타트 직렬화 제거(잠금 화면 뒤에서 웹뷰를
    // 미리 로드) + 로딩 오버레이를 onLoadProgress 로 조기 해제 + 웹뷰 콜백 참조 고정.
    // 1.4.0: 비트맵 메모리 절감(로딩 이미지를 표시 크기에 맞춘 배율별 에셋으로 분리)
    // + R8 최적화 패스 실제 활성화(proguard-android-optimize.txt). 플레이 콘솔
    // "비트맵 이미지 최적화" · "R8 최적화" 권고 대응.
    // 1.3.0: iOS 첫 출시. 안드로이드는 오퍼월 앱키 주입 경로 수정(EAS environment)
    // + R8 keep 규칙 보강, 양 플랫폼 공통으로 웹뷰 브리지 오리진 가드.
    // 1.2.0: 애드팝콘 오퍼월 네이티브 모듈 추가.
    //
    // runtimeVersion(appVersion 정책)이 이 값에서 갈리므로, 이 버전의 JS(OTA)는
    // 같은 version 으로 빌드된 바이너리에만 배포된다 — 네이티브 모듈/설정이 다른
    // 구버전 앱이 새 JS를 받아 오동작하는 일을 막는다.
    // ⚠️ plugins/ios/android 블록이나 네이티브 의존성을 건드렸으면 반드시 올릴 것.
    version: '2.0.0',
    runtimeVersion: {
      policy: 'appVersion',
    },
    updates: {
      url: 'https://u.expo.dev/fbefbc24-be24-43b4-99a1-208cdead860b',
    },
    orientation: 'portrait',
    icon: './assets/images/icon.png',
    scheme: 'webview',
    userInterfaceStyle: 'automatic',
    ios: {
      bundleIdentifier: 'store.shoppinglog.app',
      supportsTablet: true,
      // Sign in with Apple 네이티브 시트(expo-apple-authentication) 엔타이틀먼트.
      usesAppleSignIn: true,
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        NSCameraUsageDescription: '상품 사진을 촬영해 업로드하기 위해 카메라를 사용합니다.',
        NSPhotoLibraryUsageDescription: '상품 사진을 선택해 업로드하기 위해 사진 보관함에 접근합니다.',
        // ATT 문구. 아래 expo-tracking-transparency / react-native-google-mobile-ads
        // 플러그인도 prebuild 때 같은 값을 써 넣지만, 여기 직접 적어두면 플러그인
        // 구성이 바뀌어도 키가 사라지지 않는다. 이 키가 없으면 ATT 팝업을 부르는
        // 순간 iOS 가 앱을 죽인다.
        NSUserTrackingUsageDescription: IOS_TRACKING_USAGE_DESCRIPTION,
      },
    },
    android: {
      package: 'store.shoppinglog.app',
      permissions: ['android.permission.CAMERA'],
      adaptiveIcon: {
        backgroundColor: '#1371F9',
        foregroundImage: './assets/images/android-icon-foreground.png',
      },
      predictiveBackGestureEnabled: false,
      ...(GOOGLE_SERVICES_JSON ? { googleServicesFile: GOOGLE_SERVICES_JSON } : {}),
    },
    web: {
      output: 'static',
      favicon: './assets/images/favicon.png',
    },
    plugins: [
      'expo-router',
      'expo-secure-store',
      [
        // 웹 스플래시(_splash.html)와 같은 파란 배경(#3182f6) 가운데 곰돌이.
        //
        // 안드로이드 12+ 시스템 스플래시는 '배경색 + 가운데 아이콘'만 가능해서
        // 웹처럼 문구·왼쪽 정렬 그림을 넣을 수 없다. 그래서 여기서는 색만 맞추고,
        // 시스템 스플래시가 내려가면 곧바로 네이티브 홈 탭이 뜬다.
        //
        // icon.png는 배경이 #1371F9로 칠해져 있어 그대로 쓰면 새 배경색 위에
        // 파란 사각형이 드러난다. 배경만 투명하게 뺀 splash-icon.png를 쓴다
        // (런처 아이콘은 icon.png 그대로 — 건드리지 않는다).
        'expo-splash-screen',
        {
          image: './assets/images/splash-icon.png',
          imageWidth: 288,
          resizeMode: 'contain',
          backgroundColor: '#3182f6',
        },
      ],
      [
        'expo-notifications',
        {
          color: '#208AEF',
        },
      ],
      [
        'expo-local-authentication',
        {
          faceIDPermission: '쇼핑로그 앱 잠금을 해제하기 위해 Face ID를 사용합니다.',
        },
      ],
      [
        '@react-native-seoul/kakao-login',
        {
          kakaoAppKey: KAKAO_NATIVE_APP_KEY,
          // 플러그인 기본값(Kotlin 1.5.10)이 Expo 모듈 최소 요구 버전(2.1.20)보다
          // 낮아 빌드가 깨짐. React Native 0.85가 쓰는 버전과 동일하게 고정한다.
          kotlinVersion: '2.1.20',
        },
      ],
      [
        'expo-build-properties',
        {
          android: {
            extraMavenRepos: ['https://devrepo.kakao.com/nexus/content/groups/public/'],
            // R8 최적화(코드/리소스 축소) — 플레이 콘솔 "앱이 최적화되지 않음" 경고 해소.
            // 앱 크기·메모리 감소. 단, 리플렉션 기반 SDK는 아래 keep 규칙으로 보호한다
            // (R8이 클래스명을 바꾸거나 제거하면 카카오/애드팝콘이 런타임 크래시).
            enableMinifyInReleaseBuilds: true,
            enableShrinkResourcesInReleaseBuilds: true,
            extraProguardRules: [
              '# 카카오 로그인 SDK (리플렉션)',
              '-keep class com.kakao.** { *; }',
              '-keep class com.kakaoenterprise.** { *; }',
              '-dontwarn com.kakao.**',
              '# 애드팝콘(IGAWorks) 오퍼월 SDK',
              '-keep class com.igaworks.** { *; }',
              '-keep class com.adpopcorn.** { *; }',
              '-dontwarn com.igaworks.**',
              '# 애드팝콘이 기기 식별·설치 추적에 리플렉션으로 쓰는 구글 라이브러리.',
              '# 없으면 오퍼월이 캠페인 목록을 못 받아 빈 화면이 되거나 아예 안 열린다.',
              '-keep class com.android.installreferrer.** { *; }',
              '-keep public class com.google.android.gms.ads.identifier.** { public *; }',
              '-dontwarn com.android.installreferrer.**',
              '# JavascriptInterface(웹뷰 브리지) 메서드 보존',
              '-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }',
            ].join('\n'),
          },
        },
      ],
      [
        'react-native-google-mobile-ads',
        {
          androidAppId: ADMOB_ANDROID_APP_ID,
          // 값이 비면 플러그인이 GADApplicationIdentifier 를 아예 안 쓴다.
          // iOS 빌드는 위 가드에서 이미 막히므로, 여기 빈 값이 들어가는 건
          // 안드로이드 빌드일 때뿐이라 무해하다.
          ...(ADMOB_IOS_APP_ID ? { iosAppId: ADMOB_IOS_APP_ID } : {}),
          userTrackingUsageDescription: IOS_TRACKING_USAGE_DESCRIPTION,
        },
      ],
      // ATT(App Tracking Transparency). NSUserTrackingUsageDescription 은 아래
      // react-native-google-mobile-ads 플러그인도 같은 문구로 쓰지만, 요청을
      // 실제로 부르는 건 이 패키지(src/lib/tracking.ts)이므로 여기서도 명시한다.
      // 두 플러그인이 같은 값을 쓰므로 충돌하지 않는다.
      [
        'expo-tracking-transparency',
        { userTrackingPermission: IOS_TRACKING_USAGE_DESCRIPTION },
      ],
      [
        './plugins/withAdpopcorn',
        { appKey: ADPOPCORN_APP_KEY, hashKey: ADPOPCORN_HASH_KEY },
      ],
      // R8 최적화 패스 활성화(기본 규칙 파일을 proguard-android-optimize.txt 로 교체).
      // 플레이 콘솔 "R8 구성으로 인해 메모리 사용량이 증가하고 성능이 저하될 수
      // 있습니다" 권고 대응 — 자세한 배경은 plugins/withProguardOptimize.js 주석.
      './plugins/withProguardOptimize',
      // 플레이 콘솔 '최적화된 리소스 축소가 사용 설정되지 않음' 경고 해소.
      // isShrinkResources 만으로는 예전 파이프라인이 돌아서 경고가 남는다.
      './plugins/withOptimizedResourceShrinking',
      'expo-apple-authentication',
      ...(GOOGLE_IOS_URL_SCHEME
        ? [['@react-native-google-signin/google-signin', { iosUrlScheme: GOOGLE_IOS_URL_SCHEME }]]
        : []),
    ],
    experiments: {
      typedRoutes: true,
      reactCompiler: true,
    },
    extra: {
      // 네이티브 소셜 로그인 설정(src/lib/nativeSocialLogin.ts). 비어 있으면 브라우저 로그인.
      googleWebClientId: GOOGLE_WEB_CLIENT_ID,
      googleIosNative: Boolean(GOOGLE_IOS_URL_SCHEME),
      eas: {
        projectId: 'fbefbc24-be24-43b4-99a1-208cdead860b',
      },
    },
  },
};
