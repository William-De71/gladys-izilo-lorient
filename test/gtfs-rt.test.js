import { test } from 'node:test';
import assert from 'node:assert/strict';

import { decodeFeed, readVarint } from '../src/gtfs-rt.js';
import { TRIP_UPDATES, ALERTS, NOW, encodeFeed, varint } from './helpers/fixtures.js';

test('varints, negative ones on 64 bits', () => {
  assert.deepEqual(readVarint(varint(300), 0), [300n, 2]);
  assert.equal(BigInt.asIntN(64, readVarint(varint(-44), 0)[0]), -44n);
  assert.throws(() => readVarint(Buffer.from([0x80]), 0), { kind: 'invalid' });
});

test('the trip updates of the fixtures', () => {
  const feed = decodeFeed(TRIP_UPDATES);
  assert.equal(feed.timestamp, NOW / 1000);
  assert.equal(feed.tripUpdates.length, 189);
  assert.ok(feed.tripUpdates.every((update) => update.stops.length > 0 || update.cancelled));
  // Early or late, in seconds.
  const delays = feed.tripUpdates.flatMap((update) =>
    update.stops.map((stop) => stop.departure?.delay ?? stop.arrival?.delay ?? 0),
  );
  assert.ok(delays.some((delay) => delay < 0));
  assert.ok(delays.some((delay) => delay > 0));
  // The 17 skips Le Riant, without a time; three boats B1 are cancelled.
  const skipped = feed.tripUpdates.flatMap((update) => update.stops.filter((stop) => stop.skipped));
  assert.ok(skipped.length > 0);
  assert.ok(skipped.every((stop) => stop.stopId === 'RIAN1' && !stop.departure && !stop.arrival));
  const cancelled = feed.tripUpdates.filter((update) => update.cancelled);
  assert.deepEqual(
    cancelled.map((update) => update.routeId),
    ['B1', 'B1', 'B1'],
  );
});

test('the real alerts of IziLo: lines, periods, effects, texts', () => {
  const { alerts } = decodeFeed(ALERTS);
  assert.equal(alerts.length, 6);
  const riantec = alerts.find((alert) => alert.routeIds.includes('17'));
  assert.deepEqual(
    [riantec.id, riantec.effect, riantec.cause, riantec.periods],
    ['f9ed9538-9c51-4de1-8268-779bd47f6049', 6, 10, [{ start: 1774839600, end: null }]],
  );
  assert.equal(riantec.header, 'RIANTEC / Ligne 17 : arrêts non desservis dès le 30/03');
  assert.match(riantec.description, /ne seront pas desservis/);
  assert.match(riantec.url, /^https:\/\/www\.izilo\.bzh\/deviation\/.+\.pdf$/);
  const ploemeur = alerts.find((alert) => /Plœmeur/.test(alert.header));
  assert.deepEqual([ploemeur.routeIds, ploemeur.effect], [['T4', 'T4a', 'T4b', '37', '206'], 6]);
  const boat = alerts.find((alert) => alert.routeIds.includes('B4'));
  assert.deepEqual([boat.effect, boat.url], [9, '']);
  // The on-demand zones of IZI+ are not lines of the GTFS.
  const zones = alerts.find((alert) => /IZI\+/.test(alert.header));
  assert.deepEqual([zones.routeIds, zones.effect], [['ZonA', 'ZonB', 'ZonC', 'ZonD'], 7]);
});

test('cancelled trips, skipped stops, effects; garbage refused', () => {
  const feed = decodeFeed(
    encodeFeed({
      tripUpdates: [
        { tripId: '1', routeId: 'T2', cancelled: true },
        {
          tripId: '2',
          routeId: 'B4',
          directionId: 1,
          stops: [
            { stopId: 'MERV1', time: 1796626100, delay: -30 },
            { stopId: 'GE-A', skipped: true },
          ],
        },
      ],
      alerts: [{ id: 'a', routeIds: ['T3'], stopIds: ['GE-B'], effect: 1, url: 'https://x.fr' }],
    }),
  );
  assert.equal(feed.tripUpdates[0].cancelled, true);
  const [arrival, skipped] = feed.tripUpdates[1].stops;
  assert.deepEqual(arrival.departure, { delay: -30, time: 1796626100 });
  assert.equal(skipped.skipped, true);
  assert.equal(feed.tripUpdates[1].directionId, 1);
  assert.deepEqual(
    [feed.alerts[0].effect, feed.alerts[0].stopIds, feed.alerts[0].url],
    [1, ['GE-B'], 'https://x.fr'],
  );
  assert.throws(() => decodeFeed(Buffer.from('<html>Bad Gateway</html>')), { kind: 'invalid' });
  assert.throws(() => decodeFeed(Buffer.alloc(0)), { kind: 'invalid' });
});
