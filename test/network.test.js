import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

import {
  fold,
  slug,
  lineOf,
  byLine,
  groupStops,
  findLine,
  findStop,
  searchStops,
  gtfsDate,
  createNetwork,
  MODES,
} from '../src/network.js';
import { readGtfs } from '../src/gtfs.js';
import { createIziloClient } from '../src/izilo-api.js';
import { createStore } from '../src/store.js';
import { newDaySince } from '../src/time.js';
import {
  GTFS_ZIP,
  NOW,
  TZ,
  LAST_MODIFIED,
  fakeIzilo,
  GTFS_URL,
  TRIP_UPDATES_URL,
  ALERTS_URL,
  storePath,
  silent,
} from './helpers/fixtures.js';

const reference = await readGtfs(GTFS_ZIP);
const lines = reference.routes.map(lineOf).sort(byLine);
const stops = groupStops(reference.stops, reference.linesByStop);

test('names folded for comparisons, slugs for the ids', () => {
  assert.equal(fold('Gâvres - Embarcadère'), 'gavres embarcadere');
  assert.equal(fold("Gare d'Echanges"), 'gare d echanges');
  assert.equal(slug("Gare d'Echanges"), 'gare-d-echanges');
  assert.equal(gtfsDate(NOW, TZ), '20261207');
});

test('lines: route id, public name, mode and colour, in the order of the network', () => {
  assert.deepEqual(
    lines.find((line) => line.id === 'NCV1'),
    {
      id: 'NCV1',
      // "NAVETTE 1" reads "Navette 1".
      name: 'Navette 1',
      longName: "LORIENT Gare d'Échanges - Péristyle",
      mode: MODES.BUS,
      color: '#46B8A9',
      order: 11,
    },
  );
  assert.deepEqual(
    lines.find((line) => line.id === 'B4'),
    {
      id: 'B4',
      name: 'B4',
      longName: 'GÂVRES Embarcadère - PORT LOUIS Locmalo',
      mode: MODES.BOAT,
      color: '#E35197',
      order: 16,
    },
  );
  assert.equal(lines.length, 41);
  // route_sort_order: the lines T, the shuttles, the boats, then the buses.
  assert.deepEqual(
    lines.slice(0, 16).map((line) => line.id),
    'T1a T1b T2 T3 T4 T4a T4b T5 NCV1 NCV2 B1 B4 10 11 13 13a'.split(' '),
  );
  assert.deepEqual(
    lines.filter((line) => line.mode === MODES.BOAT).map((line) => line.id),
    ['B1', 'B4'],
  );
  // Without an order, by name after the ordered ones.
  assert.deepEqual(
    [
      lineOf({ id: 'Z', shortName: 'Z', type: 3, sortOrder: null }),
      lineOf({ id: '9', shortName: '9', type: 3, sortOrder: null }),
      lineOf({ id: 'T2', shortName: 'T2', type: 3, sortOrder: 3 }),
    ]
      .sort(byLine)
      .map((line) => line.id),
    ['T2', '9', 'Z'],
  );
});

test('a line is typed the way users read it', () => {
  const id = (typed) => findLine(lines, typed)?.id ?? null;
  assert.equal(id('T2'), 'T2');
  assert.equal(id('t4a'), 'T4a');
  assert.equal(id('ligne T3'), 'T3');
  assert.equal(id('Ligne 17'), '17');
  assert.equal(id('bus 11'), '11');
  assert.equal(id('017'), '17');
  assert.equal(id('40e'), '40E');
  // The boats: "B4", "bateau 4", "bateau B4", "boat 1".
  assert.equal(id('B4'), 'B4');
  assert.equal(id('bateau 4'), 'B4');
  assert.equal(id('Bateau B4'), 'B4');
  assert.equal(id('batobus 1'), 'B1');
  assert.equal(id('boat 1'), 'B1');
  // The shuttles: "Navette 1", "navette 2", "N1", the route id.
  assert.equal(id('Navette 1'), 'NCV1');
  assert.equal(id('navette 2'), 'NCV2');
  assert.equal(id('N1'), 'NCV1');
  assert.equal(id('ncv2'), 'NCV2');
  assert.equal(id('shuttle 1'), 'NCV1');
  // No boat 3 in the fixture, no line 99, "T1" is T1a or T1b.
  assert.equal(id('bateau 3'), null);
  assert.equal(id('99'), null);
  assert.equal(id('T1'), null);
  assert.equal(id(''), null);
});

test('stops: the platforms of one name in one place, their codes and lines', () => {
  assert.equal(stops.length, 1174);
  const merville = stops.find((stop) => stop.name === 'Merville');
  assert.deepEqual(merville, {
    code: 'merville',
    name: 'Merville',
    ids: ['MERV', 'MERV1'],
    platforms: ['MERV', 'MERV1'],
    lines: merville.lines,
    lat: merville.lat,
    lon: merville.lon,
  });
  assert.equal(merville.lines.length, 12);
  assert.ok(merville.lines.includes('T2') && merville.lines.includes('40E'));
  assert.ok(Math.abs(merville.lat - 47.745) < 0.01 && Math.abs(merville.lon + 3.375) < 0.01);
  // The four bays of the Gare d'Echanges make one stop.
  const station = stops.filter((stop) => stop.name === "Gare d'Echanges");
  assert.deepEqual(
    station.map((stop) => [stop.code, stop.ids]),
    [['gare-d-echanges', ['GE-A', 'GE-B', 'GE-C', 'GE-D']]],
  );
  assert.equal(station[0].lines.length, 23);
  // The boats call at the stops of the buses: B1 at Quai des Indes.
  assert.ok(stops.find((stop) => stop.code === 'quai-des-indes').lines.includes('B1'));
  // Every code is unique; a name in four places makes four stops.
  assert.equal(new Set(stops.map((stop) => stop.code)).size, stops.length);
  assert.deepEqual(
    stops.filter((stop) => stop.name === 'Kerihuel').map((stop) => [stop.code, stop.ids]),
    [
      ['kerihuel', ['KERIH']],
      ['kerihuel-2', ['KHUEL']],
      ['kerihuel-3', ['KIHU', 'KIHU1']],
      ['kerihuel-4', ['KIHUE', 'KIHUE1']],
    ],
  );
  // "Coatcoff" and "COATCOFF": one name, its most common spelling.
  const twins = groupStops(
    [
      { id: '1', code: '', name: 'Coatcoff', lat: 0, lon: 0 },
      { id: '2', code: '', name: 'COATCOFF', lat: 0, lon: 0 },
      { id: '3', code: '', name: 'Coatcoff', lat: 0, lon: 0 },
    ],
    {},
  );
  assert.deepEqual(
    twins.map((stop) => [stop.code, stop.name]),
    [['coatcoff', 'Coatcoff']],
  );
});

test('a stop is typed by its name, a few of its words or a platform id', () => {
  const code = (typed) => findStop(stops, typed)?.code ?? null;
  assert.equal(code('merville'), 'merville');
  assert.equal(code('MERVILLE'), 'merville');
  assert.equal(code("gare d'echanges"), 'gare-d-echanges');
  assert.equal(code('gare echanges'), 'gare-d-echanges');
  assert.equal(code('quai indes'), 'quai-des-indes');
  assert.equal(code('lorient gare sncf'), 'lorient-gare-sncf');
  // Platform ids are words: as written, or in lower case with a digit or a dash.
  assert.equal(code('MERV1'), 'merville');
  assert.equal(code('merv1'), 'merville');
  assert.equal(code('GE-B'), 'gare-d-echanges');
  assert.equal(code('ge-b'), 'gare-d-echanges');
  assert.equal(code('GARE'), 'la-gare');
  // "gare" is a word of many names, not the platform "GARE".
  assert.equal(code('gare'), null);
  // Four places named "Kerihuel": the user says which, by its code.
  assert.equal(code('kerihuel'), null);
  assert.equal(code('Kerihuel'), null);
  assert.equal(code('kerihuel-2'), 'kerihuel-2');
  assert.equal(findStop(stops, 'kerihuel-3').ids.join(), 'KIHU,KIHU1');
  assert.equal(code('Nulle part'), null);
  assert.equal(code(''), null);
  assert.deepEqual(
    searchStops(stops, 'gare').map((stop) => stop.name),
    [
      "Gare d'Echanges",
      'Gare de Baud',
      'Gare Maritime',
      'GARE SNCF',
      'Hennebont Gare SNCF',
      'Kerlois - Gare routière',
      'La Gare',
      'Lanvaudan Gare',
    ],
  );
  assert.deepEqual(searchStops(stops, '  '), []);
});

/**
 * @description A network on the fake IziLo, with its store.
 * @param {object} [options] - `{ path, clock }`.
 * @returns {Promise<object>} `{ network, api, fetch, store, clock, path }`.
 */
async function network({ path = storePath(), clock = { now: NOW } } = {}) {
  const fetch = fakeIzilo();
  const api = createIziloClient({
    fetch,
    now: () => clock.now,
    gtfsUrl: GTFS_URL,
    tripUpdatesUrl: TRIP_UPDATES_URL,
    alertsUrl: ALERTS_URL,
  });
  const store = createStore({ path });
  await store.load();
  return {
    network: createNetwork({
      api,
      store,
      zipPath: join(dirname(path), 'izilo-lorient-gtfs.zip'),
      now: () => clock.now,
      isNewDay: (since) => newDaySince(since, clock.now, TZ),
      timeZone: TZ,
      logger: silent,
    }),
    api,
    fetch,
    store,
    clock,
    path,
  };
}

test('the timetable is read once, kept with the zip, asked again daily (304)', async () => {
  const first = await network();
  assert.equal((await first.network.lines()).length, 41);
  assert.equal((await first.network.stops()).length, 1174);
  await first.network.resolveStop('merville');
  assert.equal(first.fetch.calls.length, 1);
  assert.equal(first.store.data.network.lastModified, LAST_MODIFIED);
  assert.ok(existsSync(join(dirname(first.path), 'izilo-lorient-gtfs.zip')));
  // A restart: the store and the zip, nothing downloaded.
  const restart = await network({ path: first.path });
  assert.equal((await restart.network.resolveLine('bateau 4')).id, 'B4');
  assert.equal(restart.fetch.calls.length, 0);
  // The next day: asked again with If-Modified-Since, unchanged.
  restart.clock.now = NOW + 24 * 3600 * 1000;
  await restart.network.lines();
  assert.deepEqual(restart.fetch.calls, [{ path: GTFS_URL, since: LAST_MODIFIED }]);
  assert.equal(restart.api.requests.notModified, 1);
  // A failure keeps what is known.
  restart.fetch.state.fail = 503;
  assert.equal((await restart.network.lines(true)).length, 41);
});

test('without anything kept, a failure is an error', async () => {
  const { network: net, fetch } = await network();
  fetch.state.fail = 'network';
  await assert.rejects(net.lines(), { kind: 'unreachable' });
});

test('the timetable of the stops: built from the zip, kept while it holds them', async () => {
  const { network: net } = await network();
  const merville = await net.resolveStop('merville');
  const station = await net.resolveStop('gare echanges');
  const first = await net.timetable([merville]);
  assert.deepEqual(first.codes, ['merville']);
  assert.equal(first.from, '20261206');
  assert.equal(first.to, '20261213');
  assert.ok(first.rows.length > 50);
  assert.ok(first.rows.every(([, stopId]) => merville.ids.includes(stopId)));
  // Kept as is for the same stop.
  assert.equal(await net.timetable([merville]), first);
  // Another stop: both.
  const both = await net.timetable([station]);
  assert.deepEqual(both.codes, ['merville', 'gare-d-echanges']);
  assert.equal(net.describeTimetable().stops.length, 2);
  assert.deepEqual(net.linesOfPlatform('EMBA2'), ['B4']);
  assert.equal(net.peekLine('NCV1').name, 'Navette 1');
  assert.equal(net.peekLine('T2').mode, 'bus');
  assert.equal(net.peekLine('B4').mode, 'boat');
});
