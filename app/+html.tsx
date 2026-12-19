import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

/**
 * Shell HTML de l'export web.
 * - viewport-fit=cover : nécessaire pour le plein écran PWA et les safe areas iOS.
 * - manifest + apple-touch-icon + apple-mobile-web-app-capable : installation
 *   sur l'écran d'accueil, puis ouverture sans barre d'adresse Safari.
 * - service worker : requis par Chrome Android pour l'installabilité.
 */
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="fr">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover"
        />
        <meta name="theme-color" content="#F7F4EE" />
        <meta name="color-scheme" content="light dark" />
        <meta
          name="description"
          content="Ling &mdash; R&eacute;ussir tout simplement. Mesurez, ex&eacute;cutez et suivez vos engagements personnels et collectifs."
        />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta
          name="apple-mobile-web-app-status-bar-style"
          content="black-translucent"
        />
        <meta name="apple-mobile-web-app-title" content="Ling" />
        <meta name="format-detection" content="telephone=no" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="stylesheet" href="/premium.css" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="icon" type="image/png" href="/favicon.png" />
        <title>Ling &mdash; R&eacute;ussir tout simplement</title>
        <ScrollViewStyleReset />
        <style
          dangerouslySetInnerHTML={{
            __html:
              'html,body,#root{height:100%;height:100dvh;overflow:hidden;background:#F7F4EE;}body{overscroll-behavior:none;overscroll-behavior-x:none;-webkit-text-size-adjust:100%;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:pan-y;}#root{display:flex;flex:1;min-height:0;min-width:0;overflow:hidden;}input,textarea,select,[contenteditable="true"]{font-size:20px!important;font-weight:700!important;-webkit-user-select:text;user-select:text;}[data-ling-ghost="1"],[data-ling-ghost="1"] *{font-size:20px!important;font-weight:700!important;letter-spacing:normal!important;}input[data-ling-compact],input[data-ling-compact]:focus{font-size:16px!important;font-weight:600!important;box-shadow:none!important;outline:none!important;background:transparent!important;border:0!important;}input:focus,textarea:focus{outline:none;box-shadow:none;}.r-150rngu{overscroll-behavior-y:contain;-webkit-overflow-scrolling:touch;}img{opacity:1!important;}*{scrollbar-width:none;-ms-overflow-style:none;-webkit-tap-highlight-color:transparent;}*::-webkit-scrollbar{width:0;height:0;display:none;}@media (min-width:700px){body{background:#E9E4D8;display:flex;justify-content:center;}#root{width:100%;max-width:560px;margin:0 auto;box-shadow:0 0 80px rgba(20,33,61,0.18);border-left:1px solid rgba(20,33,61,0.08);border-right:1px solid rgba(20,33,61,0.08);}}',
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(localStorage.getItem('ling_cache_reload_v2')!=='1'){localStorage.setItem('ling_cache_reload_v2','1');Promise.resolve().then(async()=>{if('caches' in window){const ks=await caches.keys();await Promise.all(ks.map(k=>caches.delete(k)));}if('serviceWorker' in navigator){const rs=await navigator.serviceWorker.getRegistrations();await Promise.all(rs.map(r=>r.unregister()));}const p=new URLSearchParams(location.search);p.set('v',Date.now().toString());location.replace(location.pathname+'?'+p.toString());}).catch(()=>{});}}catch(e){}",
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "document.title='Ling \u2014 R\u00e9ussir tout simplement';",
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){});});}",
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
