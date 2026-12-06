import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  plainText,
  titleOf,
  linkOf,
  readableHeader,
  alertState,
  messageOf,
  parseTraffic,
  messageAt,
  lineTraffic,
  seriousMessages,
} from '../src/traffic.js';
import { decodeFeed } from '../src/gtfs-rt.js';
import { ALERTS, NOW, rawAlert } from './helpers/fixtures.js';

const HOUR = 3600;
const now = NOW / 1000;

test('texts: plain, a title, a link', () => {
  assert.equal(plainText(' Ligne 17 <br/>déviée\r\n\n  ce matin '), 'Ligne 17\ndéviée\nce matin');
  // The pictograms opening the lines, and the closing thanks, are dropped.
  assert.equal(
    plainText(
      'Ligne T4 déviée.\n\n🚧 La rue de l’Anse du Stole est fermée.\n⛔️Arrêts non desservis : Lomener\n📆 Mercredi\n\nMerci de votre compréhension.',
    ),
    'Ligne T4 déviée.\nLa rue de l’Anse du Stole est fermée.\nArrêts non desservis : Lomener\nMercredi',
  );
  assert.equal(
    titleOf('', 'La ligne 17 est déviée dans les deux sens. Arrêts non desservis…'),
    'La ligne 17 est déviée dans les deux sens.',
  );
  assert.equal(
    linkOf('https://www.izilo.bzh/deviation/a b.pdf'),
    'https://www.izilo.bzh/deviation/a%20b.pdf',
  );
  assert.equal(linkOf('http://insecure.fr'), '');
  // A header that reads as an internal code gives way to the text; dates do not.
  assert.equal(readableHeader('    TR/L17/Dev/ TRL17Dev- 17DEV  2 SENSRUGBY'), false);
  assert.equal(readableHeader('RIANTEC / Lignes 159-161 : arrêt non desservi dès le 01/09'), true);
  assert.equal(readableHeader('Ligne B4 : Travaux embarcadère de Gâvres du 19/10 au 18/12'), true);
});

test('the weight of an alert: its effect, its severity, else its words', () => {
  const state = (fields, text = '') => alertState(rawAlert(fields), text);
  assert.equal(state({ effect: 1 }), 'major');
  assert.equal(state({ effect: 4 }), 'disrupted');
  assert.equal(state({ effect: 6 }), 'info');
  assert.equal(state({ severity: 4 }), 'major');
  // A line closed is major whatever its effect.
  assert.equal(state({ effect: 2 }, 'La ligne 17 est interrompue.'), 'major');
  assert.equal(state({ effect: 2 }, 'Service réduit l’après-midi.'), 'disrupted');
  // IziLo says MODIFIED_SERVICE for works leaving stops unserved.
  assert.equal(
    state({ effect: 6 }, 'Les arrêts Sébastopol et Place de l’Église ne seront pas desservis.'),
    'disrupted',
  );
  assert.equal(state({ effect: 6 }, 'Horaires avancés de 10 minutes.'), 'info');
  assert.equal(state({ effect: 5 }, 'Aucun bus ce soir.'), 'info');
  assert.equal(state({}, 'Aucun bateau entre Lorient et Port-Louis.'), 'major');
  assert.equal(state({}, 'La ligne T2 est déviée.'), 'disrupted');
  assert.equal(state({}, 'Arrêts non desservis dans les 2 sens.'), 'disrupted');
  assert.equal(state({}, 'Nouvel arrêt Péristyle.'), 'info');
});

test('the real alerts of IziLo: works, stops not served, a boat landing closed', () => {
  const traffic = parseTraffic(decodeFeed(ALERTS));
  assert.equal(traffic.messages.length, 6);
  assert.deepEqual(
    traffic.messages.find((message) => message.lineIds.includes('17')),
    {
      id: 'f9ed9538-9c51-4de1-8268-779bd47f6049',
      lineIds: ['17'],
      // MODIFIED_SERVICE, but stops are not served.
      state: 'disrupted',
      title: 'RIANTEC / Ligne 17 : arrêts non desservis dès le 30/03',
      text:
        'En raison de travaux, les arrêts "Sébastopol" et "Place de l\'Église" ne seront pas desservis par la ligne 17 à partir du lundi 30 mars 2026 et jusqu\'à la fin des travaux.\n' +
        'Merci de rejoindre l\'arrêt "Le Riant" ou l\'arrêt des lignes scolaires "Kerberenne" (situé en face de l\'arrêt "Kerberenne".',
      url: 'https://www.izilo.bzh/deviation/ad1895c6-6f7b-4175-8760-a71dc453c2b3.pdf',
      periods: [{ start: 1774839600000, end: null }],
      hours: '',
    },
  );
  // The works of Plœmeur: the lines T4, a reduced run until 18/12.
  const t4 = lineTraffic(traffic, 'T4', NOW);
  assert.deepEqual(
    [t4.state, t4.since, t4.messages.map((message) => message.title)],
    ['disrupted', 1794805200000, ['Travaux Plœmeur : adaptation du réseau du 16/11 au 18/12']],
  );
  // The landing of Gâvres closed for the boat B4 (STOP_MOVED).
  assert.equal(lineTraffic(traffic, 'B4', NOW).state, 'disrupted');
  // The on-demand service of the 113: an information, normal service.
  assert.deepEqual(
    [lineTraffic(traffic, '113', NOW).state, lineTraffic(traffic, '113', NOW).since],
    ['info', null],
  );
  // After 18/12 the works are over.
  const after = Date.parse('2026-12-19T10:00:00+01:00');
  assert.equal(lineTraffic(traffic, 'T4', after).state, 'normal');
  assert.equal(lineTraffic(traffic, 'B4', after).state, 'normal');
  assert.deepEqual(lineTraffic(traffic, 'T2', NOW), {
    state: 'normal',
    since: null,
    messages: [],
    upcoming: [],
  });
});

test('a platform alert concerns the lines calling there', () => {
  const message = messageOf(rawAlert({ routeIds: [], stopIds: ['EMBA2'] }), (stopId) =>
    stopId === 'EMBA2' ? ['B4'] : [],
  );
  assert.deepEqual(message.lineIds, ['B4']);
  // No line at all: dropped.
  assert.deepEqual(parseTraffic({ alerts: [rawAlert({ routeIds: [] })] }).messages, []);
});

test('periods: under way, coming, over; the state of a line', () => {
  const base = messageOf(rawAlert());
  assert.equal(messageAt(base, NOW).coming, false);
  assert.equal(messageAt({ ...base, periods: [] }, NOW).start, null);
  assert.equal(
    messageAt(
      { ...base, periods: [{ start: (now - 5 * HOUR) * 1000, end: (now - HOUR) * 1000 }] },
      NOW,
    ),
    null,
  );
  const traffic = parseTraffic({
    alerts: [
      rawAlert({ id: 'detour' }),
      rawAlert({ id: 'cut', effect: 1, periods: [{ start: now - 600, end: null }] }),
      rawAlert({
        id: 'soon',
        header: 'Marché de Noël',
        description: 'Desserte renforcée.',
        periods: [{ start: now + 24 * HOUR, end: now + 28 * HOUR }],
      }),
      rawAlert({ id: 'later', periods: [{ start: now + 5 * 24 * HOUR, end: null }] }),
    ],
  });
  const line = lineTraffic(traffic, 'T2', NOW);
  assert.equal(line.state, 'major');
  assert.equal(line.since, NOW - 600000);
  assert.deepEqual(
    line.messages.map((m) => m.id),
    ['cut', 'detour'],
  );
  assert.deepEqual(
    line.upcoming.map((m) => m.id),
    ['soon'],
  );
  assert.equal(seriousMessages(line).length, 2);
  assert.equal(lineTraffic(traffic, 'T3', NOW).state, 'normal');
  assert.equal(lineTraffic(null, '1', NOW).state, 'unknown');
  const info = parseTraffic({
    alerts: [rawAlert({ effect: 6, header: 'Nouvel arrêt', description: 'Arrêt provisoire.' })],
  });
  assert.deepEqual(
    [lineTraffic(info, 'T2', NOW).state, lineTraffic(info, 'T2', NOW).since],
    ['info', null],
  );
});
