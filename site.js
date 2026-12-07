// Settings of ONE site: what this copy of the map does that belongs to whoever runs it. The template ships with all of it off,
// so a copy of this repository never counts visits into somebody else's account and never carries somebody else's name.
//
//   analytics  null = no counting at all (no script, no request). To count visits on your own site, give your own accounts:
//                { host: 'you.example',                                  // counts only when the page runs on this address (not on localhost or a preview)
//                  goatcounter: 'https://you.goatcounter.com/count',     // optional, no cookies; the events are read here
//                  ga: 'G-XXXXXXXXXX',                                   // optional, Google tag: the same events are sent to it
//                  cloudflare: '<beacon token>' }                        // optional, Cloudflare Web Analytics
//              Each part is optional. What is counted, and what never is: docs/analytics.md.
//   credit     null = no line. A line in the footer, "Made by @you", linking to your profile:
//                { handle: 'you', url: 'https://x.com/you' }
//   shareX     true = a "Post on X" button next to "Copy link": it opens X's own compose box with the current result and link.
//              Nothing is read from the visitor, nothing is sent anywhere until they press it.
//   shortLinks null = no short links: a shared map lives only in its long link (nothing is uploaded). With a server of your own
//              that speaks the API at the end of mine.js (the author's: workers/trip-links in his homepage repository):
//                { endpoint: '/m' }                                      // the maker's "Copy link" becomes "Get your link" (a short link)
//              A short link stores the map on that server; the line under the buttons says so, and nothing is sent until the
//              button is pressed. If no short link can be made (offline, server down), the long link is copied instead.
//                { endpoint: '/m', fullLink: true }                      // also a quiet line under the buttons: "Copy the full link instead"
//              After a link is made the maker also gets a private edit link (<site>/m/<id>#k=<token>) to copy or send to themselves.
//   feedback   null = no feedback button. A "Feedback" button (top bar from 900 px wide, and the last line of About) that loads
//              your own module and calls its openFeedback({ page, lang, view, where, track }) — see yizhouyu.dev/assets/feedback.js:
//                { module: '/assets/feedback.js' }
//              The module gets the map, the open place's code, the mode and the language; never names, marks or the # part.
//   moreMaps   [] = nothing. Links to other maps of yours, at the end of About and in the line under the list:
//                [{ en: 'Visa map', zh: '签证地图', href: '/demo/visa/' }, …]
//
// The author's own site keeps its settings in his homepage repository (tools/trip_site.js), which replaces this file when the page is
// published there. Delete or replace this file's values for your own copy.
export const SITE = {
  analytics: null,
  credit: null,
  shareX: true,
  shortLinks: null,
  moreMaps: [],
  feedback: null,
};
