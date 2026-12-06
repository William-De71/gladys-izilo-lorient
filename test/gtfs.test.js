import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  baseName,
  zipEntries,
  readEntry,
  splitCsvLine,
  eachRow,
  gtfsSeconds,
  serviceDates,
  readGtfs,
} from '../src/gtfs.js';
import { GTFS_ZIP, makeZip, gtfsFiles } from './helpers/fixtures.js';

test('a zip, deflated or stored, read through its central directory', async () => {
  for (const store of [false, true]) {
    const zip = makeZip({ 'a.txt': 'héllo', 'dir/b.txt': 'b' }, { store });
    const entries = zipEntries(zip);
    assert.deepEqual([...entries.keys()], ['a.txt', 'b.txt']);
    assert.equal((await readEntry(zip, entries, 'a.txt')).toString('utf8'), 'héllo');
    assert.equal(await readEntry(zip, entries, 'none.txt'), null);
  }
  assert.throws(() => zipEntries(Buffer.from('not a zip at all, not at all')), {
    kind: 'invalid',
  });
});

test('CSV: quotes, CRLF, a byte order mark', () => {
  assert.deepEqual(splitCsvLine('a,"b, c",d'), ['a', 'b, c', 'd']);
  assert.deepEqual(splitCsvLine('"say ""hi""",x'), ['say "hi"', 'x']);
  const rows = [];
  eachRow(Buffer.from('﻿id,name\r\n1,"Gare, Lorient"\r\n\r\n2,Merville\r\n'), (row, column) =>
    rows.push([row[column('id')], row[column('name')]]),
  );
  assert.deepEqual(rows, [
    ['1', 'Gare, Lorient'],
    ['2', 'Merville'],
  ]);
  eachRow(null, () => assert.fail('no row'));
});

test('GTFS times beyond midnight; the dates of the services', () => {
  assert.equal(gtfsSeconds('06:43:00'), 6 * 3600 + 43 * 60);
  assert.equal(gtfsSeconds('25:10:30'), 25 * 3600 + 10 * 60 + 30);
  assert.equal(gtfsSeconds('soon'), null);
  const calendar = Buffer.from(
    'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n' +
      'WEEK,1,1,1,1,1,0,0,20261001,20261231\n',
  );
  const dates = Buffer.from(
    'service_id,date,exception_type\nWEEK,20261028,2\nSUN,20261101,1\nOLD,20250101,1\n',
  );
  assert.deepEqual(Object.fromEntries(serviceDates(calendar, dates, '20261026', '20261102')), {
    WEEK: ['20261026', '20261027', '20261029', '20261030', '20261102'],
    SUN: ['20261101'],
  });
});

test('the GTFS of IziLo: reference data, then the departures of some platforms', async () => {
  const reference = await readGtfs(GTFS_ZIP);
  // The lines of the trips kept in the fixture.
  assert.equal(reference.routes.length, 41);
  // Every platform: IziLo has no parent station.
  assert.equal(reference.stops.length, 2078);
  assert.equal(reference.timetable, null);
  // The boat B4, at Embarcadère (Gâvres).
  assert.deepEqual(reference.linesByStop.EMBA2, ['B4']);
  assert.deepEqual(
    reference.routes.filter((route) => route.type !== 3).map((route) => [route.id, route.type]),
    [
      ['B1', 4],
      ['B4', 4],
    ],
  );
  // The order of the network.
  assert.deepEqual(
    reference.routes.slice(0, 3).map((route) => [route.id, route.shortName, route.sortOrder]),
    [
      ['T1a', 'T1a', 1],
      ['T1b', 'T1b', 2],
      ['T2', 'T2', 3],
    ],
  );
  const { timetable } = await readGtfs(GTFS_ZIP, {
    stopIds: new Set(['MERV1', 'GE-A']),
    from: '20261207',
    to: '20261208',
  });
  assert.equal(timetable.rows.length, 119);
  assert.equal(timetable.rows.filter((row) => row[1] === 'GE-A').length, 77);
  for (const [tripId, stopId, seconds] of timetable.rows) {
    assert.ok(['MERV1', 'GE-A'].includes(stopId));
    assert.ok(seconds > 0 && seconds < 30 * 3600);
    const trip = timetable.trips[tripId];
    assert.ok(timetable.services[trip[1]].length > 0, tripId);
  }
  // A terminus is an arrival, never a departure.
  const files = gtfsFiles();
  const last = files['stop_times.txt'].trim().split('\n').at(-1).split(',');
  const { timetable: end } = await readGtfs(GTFS_ZIP, {
    stopIds: new Set([last[3]]),
    from: '20261206',
    to: '20261213',
  });
  assert.ok(!end.rows.some(([tripId]) => tripId === last[0]));
});

test('the bays of the Gare d’Echanges make one stop name', async () => {
  assert.equal(baseName("Gare d'Echanges - Quai A"), "Gare d'Echanges");
  assert.equal(baseName("Gare d'Echanges - Quai D"), "Gare d'Echanges");
  assert.equal(baseName('Quai des Indes'), 'Quai des Indes');
  assert.equal(baseName('Quai 9'), 'Quai 9');
  assert.equal(baseName('Victor Hugo - Gare Routière'), 'Victor Hugo - Gare Routière');
  const reference = await readGtfs(GTFS_ZIP);
  assert.deepEqual(
    reference.stops.filter((stop) => stop.id.startsWith('GE-')).map((stop) => stop.name),
    ["Gare d'Echanges", "Gare d'Echanges", "Gare d'Echanges", "Gare d'Echanges"],
  );
});

test('headsigns: spaces collapsed, "Aller" / "Retour" take the last stop', async () => {
  const files = {
    'routes.txt': 'route_id,route_short_name,route_long_name,route_type\nP71,P71,Plomelin,3\n',
    'stops.txt':
      'stop_id,stop_name,stop_lat,stop_lon\nS1,Lorient,48,-4.1\nS2,Kroas Kermel,47.95,-4.15\n',
    'trips.txt':
      'route_id,service_id,trip_id,trip_headsign,direction_id\n' +
      'P71,ALL,T1,"PLOMELIN  Kroas Kermel",0\nP71,ALL,T2,Aller,0\n',
    'calendar.txt':
      'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n' +
      'ALL,1,1,1,1,1,1,1,20261201,20261231\n',
    'stop_times.txt':
      'trip_id,arrival_time,departure_time,stop_id,stop_sequence\n' +
      'T1,07:00:00,07:00:00,S1,1\nT1,07:20:00,07:20:00,S2,2\n' +
      'T2,08:00:00,08:00:00,S1,1\nT2,08:20:00,08:20:00,S2,2\n',
  };
  const { timetable } = await readGtfs(makeZip(files), {
    stopIds: new Set(['S1']),
    from: '20261205',
    to: '20261205',
  });
  assert.equal(timetable.trips.T1[2], 'PLOMELIN Kroas Kermel');
  assert.equal(timetable.trips.T2[2], 'Kroas Kermel');
});

test('a GTFS without its files is refused', async () => {
  await assert.rejects(readGtfs(makeZip({ 'agency.txt': 'agency_id\n1\n' })), {
    kind: 'invalid',
  });
});
