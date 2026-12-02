// 인스타그램·카카오톡 등 앱 안 브라우저 감지와 외부 브라우저 전환 (기획안 7장)
export function detectInApp(ua = navigator.userAgent) {
  const u = ua.toLowerCase();
  const app =
    /kakaotalk/.test(u) ? 'kakao' :
    /instagram/.test(u) ? 'instagram' :
    /fban|fbav|fb_iab/.test(u) ? 'facebook' :
    /naver\(inapp/.test(u) ? 'naver' :
    /line\//.test(u) ? 'line' :
    /threads|barcelona/.test(u) ? 'threads' :
    /; wv\)/.test(u) ? 'webview' : null;
  const os = /iphone|ipad|ipod/.test(u) ? 'ios' : /android/.test(u) ? 'android' : 'other';
  return { app, os, inApp: !!app };
}

// 자동 전환을 시도한다. 성공하면 이 페이지는 떠나므로 true를 돌려줄 일이 거의 없다.
export function tryOpenExternal({ app, os }) {
  const url = location.href;
  if (app === 'kakao') {
    location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url);
    return true;
  }
  if (os === 'android') {
    const noScheme = url.replace(/^https?:\/\//, '');
    location.href = `intent://${noScheme}#Intent;scheme=https;package=com.android.chrome;end`;
    return true;
  }
  return false;
}

export function deviceInfo(ua = navigator.userAgent) {
  const u = ua.toLowerCase();
  const device = /ipad|tablet/.test(u) ? 'tablet' : /mobi|iphone|android/.test(u) ? 'mobile' : 'desktop';
  const browser = /edg\//.test(u) ? 'edge' : /samsungbrowser/.test(u) ? 'samsung' : /crios|chrome/.test(u) ? 'chrome' :
    /safari/.test(u) ? 'safari' : /firefox|fxios/.test(u) ? 'firefox' : 'other';
  return { device, browser };
}
