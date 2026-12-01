// Turns a geolocation error into a message the customer can act on. Once location is blocked, the
// browser fails straight away and never shows its permission prompt again, so the customer has to
// change a setting themselves. Each platform keeps that setting somewhere different.

export const PERMISSION_DENIED = 1;

// iPadOS reports itself as a Mac, so a Mac with a touch screen is treated as an iPad
export const isAppleMobile = (nav = typeof navigator !== 'undefined' ? navigator : null) => {
  if (!nav) return false;
  const ua = nav.userAgent || '';
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints || 0) > 1);
};

const IOS_BLOCKED = 'Location is turned off for Safari, so your iPhone did not ask. To allow it, open Settings > '
  + 'Privacy & Security > Location Services, make sure it is on, tap Safari Websites and choose '
  + '"While Using the App". If it is already allowed there, tap the page menu next to the address bar in Safari, '
  + 'open Website Settings and set Location to Ask or Allow. Then reload this page and try again.';

export const isAndroid = (nav = typeof navigator !== 'undefined' ? navigator : null) => /Android/.test(nav?.userAgent || '');

const ANDROID_BLOCKED = 'Location is blocked for this site, so your phone did not ask. In Chrome, tap the icon on the '
  + 'left of the address bar, open Permissions (or Site settings) and set Location to Allow. Also check that '
  + 'Location is on in your phone\'s quick settings, and that Chrome is allowed location under Settings > Apps > '
  + 'Chrome > Permissions. Then reload this page and try again.';

const OTHER_BLOCKED = 'Location access is blocked for this site. Allow it in your browser\'s site settings '
  + '(tap the icon next to the address bar), make sure your phone\'s location is on, then try again.';

export const locationErrorMessage = (error, fallback, nav) => {
  if (error?.code !== PERMISSION_DENIED) return fallback;
  if (isAppleMobile(nav)) return IOS_BLOCKED;
  return isAndroid(nav) ? ANDROID_BLOCKED : OTHER_BLOCKED;
};
