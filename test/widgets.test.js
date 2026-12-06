// The widget contents pass the validator of the SDK (what the core would
// drop or truncate), in every language.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';

import {
  buildDeparturesWidget,
  buildTrafficWidget,
  messageContent,
  readCount,
  routeValue,
  shortDate,
  dateText,
  BOARD_COUNT,
} from '../src/widgets.js';
import { parseTraffic, lineTraffic } from '../src/traffic.js';
import { LANGUAGES } from '../src/i18n.js';
import { NOW, TZ, passage, rawAlert, fixturePassages } from './helpers/fixtures.js';

const MERVILLE = await fixturePassages('Merville');
const STATION = await fixturePassages("Gare d'Echanges");
const line = (id, name, mode = 'bus') => ({ id, name, mode });

/**
 * @description Assert that the core would keep the content whole.
 * @param {object} content - The content.
 * @param {string} label - For the message.
 */
function assertValid(content, label) {
  assert.deepEqual(validateWidgetContent(content), [], label);
}

test('departures widget: one compact row per route, soonest first, in every language', () => {
  for (const language of LANGUAGES) {
    const content = buildDeparturesWidget({
      title: 'Merville',
      passages: MERVILLE,
      readAt: NOW,
      count: 6,
      language,
      now: NOW,
      timeZone: TZ,
    });
    assertValid(content, language);
    const [heading, caption, status] = content.components;
    assert.equal(heading.text, 'Merville');
    assert.match(caption.text, /^IziLo · .*07:46/);
    assert.equal(status.items.length, 6);
  }
  const fr = buildDeparturesWidget({
    title: 'Merville',
    passages: MERVILLE,
    readAt: NOW,
    count: 4,
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  assert.deepEqual(
    fr.components[2].items.map((item) => [item.label, item.value]),
    [
      ['T4 → Ploemeur Pen Palud', 'À l’approche'],
      ['T3 → Les Pins', 'À l’approche · 13 min'],
      ['11 → LORIENT Les Ormes', '2 min'],
      ['T3 → Parc des Expositions', '3 min · 10 min'],
    ],
  );
});

test('departures widget: a cancelled trip and a late one colour their row', () => {
  const passages = [
    passage({ time: '07:50', destination: 'La Base', cancelled: true, trip: 'C1' }),
    passage({ time: '07:58', destination: 'La Base', trip: 'C2' }),
    passage({ time: '07:48', line: '31', destination: 'Le Resto', delay: 6 }),
    passage({ time: '07:52', line: 'T3', destination: 'Les Pins' }),
  ].sort((a, b) => a.at - b.at);
  const content = buildDeparturesWidget({
    title: 'Merville',
    passages,
    readAt: NOW,
    count: 6,
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(content, 'troubled');
  assert.deepEqual(
    content.components[2].items.map((item) => [item.label, item.value, item.color]),
    [
      ['T3 → Les Pins', '5 min', 'success'],
      ['31 → Le Resto', '7 min', 'warning'],
      ['T2 → La Base', 'supprimé 07:50 · 11 min', 'warning'],
    ],
  );
});

test('departures widget: the two next trips, the cancellations of the hour, the colour of what is shown', () => {
  const rows = (passages) =>
    buildDeparturesWidget({
      title: 'Merville',
      passages: passages.sort((a, b) => a.at - b.at),
      readAt: NOW,
      count: 6,
      language: 'fr',
      now: NOW,
      timeZone: TZ,
    }).components[2].items.map((item) => [item.label, item.value, item.color]);
  const pins = (fields) => passage({ line: 'T3', destination: 'Les Pins', ...fields });
  // A cancellation after the two next trips is shown: it explains the orange.
  assert.deepEqual(
    rows([
      pins({ time: '07:52' }),
      pins({ time: '08:02' }),
      pins({ time: '08:12', cancelled: true }),
    ]),
    [['T3 → Les Pins', '5 min · 15 min · supprimé 08:12', 'warning']],
  );
  // A cancellation between two trips does not hide the second one.
  assert.deepEqual(
    rows([
      pins({ time: '07:52' }),
      pins({ time: '08:02', cancelled: true }),
      pins({ time: '08:12' }),
    ]),
    [['T3 → Les Pins', '5 min · supprimé 08:02 · 25 min', 'warning']],
  );
  // Beyond the hour, the same service day: still two trips.
  assert.deepEqual(rows([pins({ time: '23:55' }), pins({ time: '24:05' })]), [
    ['T3 → Les Pins', '23:55 · 00:05', 'success'],
  ]);
  // Too long for one line: the trip after the next goes first, then the
  // latest cancellations; the next trip that runs always stays.
  const far = (fields) => passage({ destination: 'Lorient La Base K3', ...fields });
  assert.deepEqual(
    rows([
      far({ time: '07:49', cancelled: true }),
      far({ time: '07:50', cancelled: true }),
      far({ time: '07:53' }),
      far({ time: '08:07' }),
    ]),
    [['T2 → Lorient La Base K3', 'supprimé 07:49 · 6 min', 'warning']],
  );
  // A row cut down to its next trip is no longer orange for what it hides.
  const longest = (fields) =>
    passage({
      destination: "LORIENT La Base Cité de la Voile par Gare d'Echanges et Merville",
      ...fields,
    });
  assert.deepEqual(
    rows([longest({ time: '07:50', cancelled: true }), longest({ time: '07:53' })]).map(
      ([, value, color]) => [value, color],
    ),
    [['6 min', 'success']],
  );
});

test('departures widget: times beyond an hour, nothing announced', () => {
  const options = { language: 'en', now: NOW, timeZone: TZ };
  const late = [passage({ time: '07:52' }), passage({ time: '24:10', realtime: false })];
  assert.equal(routeValue(late, options), '5 min · 00:10');
  // A night passage of the same service day stays a plain time; the next
  // service day says its day, and only the next passage is shown then.
  assert.equal(routeValue([passage({ time: '24:30' })], options), '00:30');
  const timetable = (time) => passage({ time, realtime: false });
  const morning = buildDeparturesWidget({
    title: 'Kerihuel',
    passages: [timetable('30:50'), timetable('31:20')],
    readAt: NOW,
    count: 6,
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(morning, 'tomorrow');
  assert.equal(morning.components[2].items[0].value, 'demain 06:50');
  assert.equal(routeValue([timetable('53:10')], options), 'Wed 05:10');
  const empty = buildDeparturesWidget({
    title: 'Kerihuel',
    passages: [],
    readAt: NOW,
    count: 6,
    language: 'de',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(empty, 'empty');
  assert.equal(
    empty.components[1].text,
    'Keine Abfahrt angekündigt. IziLo · aktualisiert um 07:46.',
  );
  assert.equal(empty.ttl_seconds, 300);
});

test('departures widget: several stops in one list, a row per stop then its routes', () => {
  const content = buildDeparturesWidget({
    boards: [
      { title: 'Merville', label: 'Merville', passages: MERVILLE, readAt: NOW },
      {
        title: "Gare d'Echanges",
        label: "Gare d'Echanges",
        passages: STATION,
        readAt: NOW - 60000,
      },
      { title: 'Kerihuel', label: 'Kerihuel', passages: [], readAt: NOW },
    ],
    count: 6,
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(content, 'several');
  const [heading, caption, status] = content.components;
  assert.equal(heading.text, "Merville · Gare d'Echanges · Kerihuel");
  assert.equal(caption.text, 'IziLo');
  assert.equal(status.items[0].icon, 'map-pin');
  assert.equal(status.items[0].value, 'lu à 07:46');
  // The Gare d'Echanges, read a minute earlier.
  const station = status.items.findIndex((item) => item.label === "Gare d'Echanges");
  assert.deepEqual(
    status.items.slice(station, station + 3).map((item) => [item.label, item.value]),
    [
      ["Gare d'Echanges", 'lu à 07:45'],
      ['11 → CLEGUER La Croix Rouge', 'À l’approche'],
      ['T1a → Kerguillette', 'À l’approche · 8 min'],
    ],
  );
  assert.equal(status.items.at(-1).value, 'Aucun passage annoncé');
  assert.ok(status.items.length <= 10);
});

test('traffic widget: states, messages under way and coming, in every language', () => {
  const traffic = parseTraffic({
    alerts: [
      rawAlert(),
      rawAlert({
        id: 'info-shuttle',
        routeIds: ['NCV1'],
        effect: 7,
        header: 'Horaires de Noël',
        description: 'Le samedi 19 décembre, la Navette 1 circule jusqu’à 21 h.',
        url: 'https://www.izilo.bzh/deviation/info.pdf',
      }),
      rawAlert({
        id: 'kerforn',
        routeIds: ['T3'],
        header: 'TR/LT3/Dev/ CODE',
        description:
          'Travaux rue de Kerforn : la ligne T3 est déviée. Arrêts non desservis : Kerforn et Le Ter.',
        periods: [{ start: NOW / 1000 + 2 * 86400, end: NOW / 1000 + 2 * 86400 + 5 * 3600 }],
      }),
      rawAlert({
        id: 'riantec',
        routeIds: ['17'],
        effect: 1,
        header: 'Travaux Riantec - ligne 17',
        description: 'La ligne 17 est interrompue entre Riantec et Locmiquélic.',
        periods: [{ start: 1789354800, end: 1798747200 }],
      }),
    ],
  });
  const lines = [
    line('T2', 'T2'),
    line('NCV1', 'Navette 1'),
    line('T3', 'T3'),
    line('17', '17'),
    line('B4', 'B4', 'boat'),
  ].map((entry) => ({ line: entry, traffic: lineTraffic(traffic, entry.id, NOW) }));
  for (const language of LANGUAGES) {
    const content = buildTrafficWidget({ lines, readAt: NOW, language, now: NOW, timeZone: TZ });
    assertValid(content, language);
  }
  const fr = buildTrafficWidget({ lines, readAt: NOW, language: 'fr', now: NOW, timeZone: TZ });
  const [heading, status, cards, caption] = fr.components;
  assert.equal(heading.text, 'Trafic IziLo');
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value, item.color]),
    [
      ['Ligne T2', 'Trafic perturbé', 'warning'],
      ['Navette 1', 'Info trafic', 'info'],
      ['Ligne T3', 'Trafic normal', 'success'],
      ['Ligne 17', 'Trafic très perturbé', 'danger'],
      ['Bateau B4', 'Trafic normal', 'success'],
    ],
  );
  // Under way, the heaviest first, then the coming ones, with their period.
  assert.deepEqual(
    cards.items.map((item) => [item.title, item.badge.text, item.subtitle]),
    [
      ['Travaux Riantec - ligne 17', 'Ligne 17', 'Forte perturbation · 14/09 05:00 → 31/12 21:00'],
      ['LORIENT / Ligne T2 : travaux rue de Merville', 'Ligne T2', 'Perturbation · 06:46 → 10:46'],
      ['Horaires de Noël', 'Navette 1', 'Information · 06:46 → 10:46'],
      [
        'Travaux rue de Kerforn : la ligne T3 est déviée.',
        'Ligne T3',
        'À venir · 09/12 07:46 → 09/12 12:46',
      ],
    ],
  );
  assert.match(cards.items[1].description, /non desservis/);
  assert.doesNotMatch(cards.items[1].description, /Merci|⛔/);
  assert.equal(cards.items[2].links[0].url, 'https://www.izilo.bzh/deviation/info.pdf');
  assert.equal(caption.text, 'IziLo · mis à jour à 07:46');
  // Nothing to say.
  const calm = buildTrafficWidget({
    lines: [lines[4]],
    readAt: NOW,
    language: 'es',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(calm, 'calm');
  assert.equal(
    calm.components[2].text,
    'Ningún aviso de tráfico para estas líneas. IziLo · actualizado a las 07:46.',
  );
});

test('messages and settings', () => {
  assertValid(messageContent('Hello'), 'message');
  assert.equal(readCount(undefined, BOARD_COUNT), BOARD_COUNT.default);
  assert.equal(readCount('99', BOARD_COUNT), BOARD_COUNT.max);
  assert.equal(readCount(0, BOARD_COUNT), BOARD_COUNT.min);
  assert.equal(shortDate(Date.parse('2026-12-31T22:59:00Z'), TZ), '31/12');
  assert.equal(shortDate(null, TZ), '');
  assert.equal(dateText(Date.parse('2026-12-07T06:48:00Z'), NOW, TZ), '07:48');
  assert.equal(dateText(Date.parse('2026-12-06T20:31:00Z'), NOW, TZ), '06/12 21:31');
  assert.equal(dateText(null, NOW, TZ), '');
});
