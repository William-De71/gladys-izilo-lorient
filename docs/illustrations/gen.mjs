// Builds the widget contents of the illustrations with the integration's own
// code: node gen.mjs <repo> <out.json> (run by render.sh)
//
// The two widgets on a Monday morning in Lorient: the open data of IziLo
// kept in test/fixtures (the GTFS of Merville, the trip updates of
// 2026-12-07 at 07:46 and the 6 real alerts of the network) go through the
// real code (src/gtfs.js, src/departures.js, src/traffic.js) and the real
// widget builders (src/widgets.js). The traffic widget shows the real
// alerts: the works of Plœmeur (T4), the landing of Gâvres closed (boat B4)
// and the stops of Riantec not served (17), the T2, the boat B1 and the
// Navette 1 without an alert.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const [repo, out] = process.argv.slice(2);
const load = (path) => import(pathToFileURL(`${repo}/${path}`).href);
const { buildDeparturesWidget, buildTrafficWidget } = await load('src/widgets.js');
const { parseTraffic, lineTraffic } = await load('src/traffic.js');
const { LANGUAGES } = await load('src/i18n.js');
const { NOW, TZ, fixturePassages, ALERTS } = await load('test/helpers/fixtures.js');
const { decodeFeed } = await load('src/gtfs-rt.js');
const manifest = JSON.parse(readFileSync(`${repo}/gladys-assistant-integration.json`, 'utf8'));

const passages = await fixturePassages('Merville');
const traffic = parseTraffic(decodeFeed(ALERTS));
const LINES = [
  { id: 'T2', name: 'T2', mode: 'bus' },
  { id: 'T4', name: 'T4', mode: 'bus' },
  { id: 'NCV1', name: 'Navette 1', mode: 'bus' },
  { id: 'B1', name: 'B1', mode: 'boat' },
  { id: 'B4', name: 'B4', mode: 'boat' },
  { id: '17', name: '17', mode: 'bus' },
];
const lines = LINES.map((line) => ({ line, traffic: lineTraffic(traffic, line.id, NOW) }));

const contents = {};
for (const language of LANGUAGES) {
  contents[language] = {
    departures: buildDeparturesWidget({
      title: 'Merville',
      passages,
      readAt: NOW,
      count: 8,
      language,
      now: NOW,
      timeZone: TZ,
    }),
    traffic: buildTrafficWidget({
      lines,
      readAt: NOW - 2 * 60 * 1000,
      language,
      now: NOW,
      timeZone: TZ,
    }),
  };
}
const widgets = Object.fromEntries(
  manifest.widgets.map((w) => [w.key, { icon: w.icon, label: w.label }]),
);
writeFileSync(out, JSON.stringify({ now: NOW, widgets, contents }));
