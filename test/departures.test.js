import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  directionTerms,
  serviceStart,
  indexTripUpdates,
  applyRealtime,
  buildPassages,
  minutesLeft,
  upcomingPassages,
  cancelledPassages,
  routeOf,
} from '../src/departures.js';
import { decodeFeed } from '../src/gtfs-rt.js';
import { NOW, encodeFeed, paris, passage, fixturePassages } from './helpers/fixtures.js';

const MINUTE = 60 * 1000;
const index = (tripUpdates) => indexTripUpdates(decodeFeed(encodeFeed({ tripUpdates })));

test('GTFS times count from noon minus 12 hours, even when the clocks change', () => {
  assert.equal(serviceStart('20261207'), Date.parse('2026-12-06T23:00:00Z'));
  // 25 October 2026: back to winter time at 03:00. Noon minus 12 hours is
  // 01:00 summer time, not midnight.
  assert.equal(serviceStart('20261025'), Date.parse('2026-10-24T23:00:00Z'));
  assert.deepEqual(directionTerms('Parc des Expositions | La Base'), [
    'parc des expositions',
    'la base',
  ]);
  assert.deepEqual(directionTerms(''), []);
});

test('real time: the estimate of the platform, the closest one on a loop line', () => {
  const scheduled = paris('07:50');
  const at = (minutes) => (scheduled + minutes * MINUTE) / 1000;
  const updates = index([
    {
      tripId: '1',
      stops: [
        { stopId: 'MERV1', time: at(-40), delay: 0 },
        { stopId: 'MERV', time: at(-5), delay: 30 },
        { stopId: 'MERV1', time: at(3), delay: 120 },
      ],
    },
    { tripId: '2', cancelled: true },
    { tripId: '3', stops: [{ stopId: 'MERV1', skipped: true }] },
  ]);
  assert.deepEqual(applyRealtime(updates.get('1'), 'MERV1', scheduled, NOW), {
    at: scheduled + 3 * MINUTE,
    realtime: true,
    cancelled: false,
  });
  // No estimate for this platform: the delay of the platform before it.
  assert.deepEqual(applyRealtime(updates.get('1'), 'BAYA', scheduled, NOW), {
    at: scheduled + 30000,
    realtime: true,
    cancelled: false,
  });
  assert.equal(applyRealtime(updates.get('2'), 'MERV1', scheduled, NOW).cancelled, true);
  // A cancelled trip of today says nothing of tomorrow.
  assert.equal(
    applyRealtime(updates.get('2'), 'MERV1', scheduled + 24 * 60 * MINUTE, NOW).cancelled,
    false,
  );
  assert.equal(applyRealtime(updates.get('3'), 'MERV1', scheduled, NOW).cancelled, true);
  // No update, or one of another day: the timetable only.
  assert.deepEqual(applyRealtime(undefined, 'MERV1', scheduled, NOW), {
    at: scheduled,
    realtime: false,
    cancelled: false,
  });
  assert.equal(
    applyRealtime(updates.get('1'), 'MERV1', scheduled + 24 * 60 * MINUTE, NOW).realtime,
    false,
  );
});

test('the passages of a real stop: timetable, real time, filters', async () => {
  const merville = await fixturePassages('Merville');
  assert.equal(merville.length, 54);
  assert.ok(merville.every((p, i) => i === 0 || merville[i - 1].at <= p.at));
  // The buses under way are followed: a T4 towards Pen Palud, now.
  const [first] = merville;
  assert.deepEqual(
    [first.line, first.destination, first.realtime, first.delay, minutesLeft(first, NOW)],
    ['T4', 'Ploemeur Pen Palud', true, 2, 0],
  );
  assert.ok(merville.some((p) => p.realtime && p.delay < 0));
  assert.ok(merville.some((p) => p.realtime && p.delay >= 4));
  // The trips leaving later are not followed yet: the timetable.
  assert.ok(merville.some((p) => !p.realtime));
  assert.ok(merville.every((p) => p.at > NOW - 30000 && p.at <= NOW + 24 * 60 * MINUTE));
  // The next three hours, eight per route at most.
  const routes = Map.groupBy(merville, routeOf);
  assert.ok([...routes.values()].every((list) => list.length <= 8));
  const timetable = await fixturePassages('Merville', { realtime: false });
  assert.ok(timetable.every((p) => !p.realtime && p.delay === 0));
  const lineT2 = await fixturePassages('Merville', {
    lineId: 'T2',
    direction: 'parc des expositions|les pins',
  });
  assert.equal(lineT2.length, 8);
  assert.deepEqual(
    lineT2.slice(0, 2).map((p) => [p.line, p.destination, p.realtime, p.delay]),
    [
      ['T2', 'Parc des Expositions', true, -1],
      ['T2', 'Parc des Expositions', true, 4],
    ],
  );
  // The 17 skips Le Riant: cancelled passages, without real time.
  const riant = await fixturePassages('Le Riant');
  assert.deepEqual(
    riant.slice(0, 2).map((p) => [p.line, p.destination, p.cancelled, p.realtime]),
    [
      ['17', 'Pen Mané', true, false],
      ['17', 'Pen Mané', true, false],
    ],
  );
  // The boats: B1 at Quai des Indes (some cancelled), B4 at Embarcadère.
  const indes = await fixturePassages('Quai des Indes');
  const boats = indes.filter((p) => p.line === 'B1');
  assert.ok(boats.some((p) => p.cancelled) && boats.some((p) => !p.cancelled));
  assert.ok(boats.every((p) => p.platform === 'INDE2' && p.destination === 'Pen Mané'));
  assert.deepEqual(
    (await fixturePassages('Embarcadère')).map((p) => [p.line, p.destination]),
    [
      ['B4', 'Locmalo'],
      ['B4', 'Locmalo'],
      ['B4', 'Locmalo'],
      ['B4', 'Locmalo'],
    ],
  );
  assert.deepEqual(buildPassages({ timetable: null, stop: { ids: [] }, now: NOW }), []);
});

test('waits, the passages to come, the cancelled ones', () => {
  const list = [
    passage({ time: '07:42' }),
    passage({ time: '07:52', cancelled: true }),
    passage({ time: '07:57' }),
  ];
  assert.equal(minutesLeft(list[2], NOW), 10);
  assert.equal(minutesLeft(list[0], NOW), 0);
  assert.deepEqual(
    upcomingPassages(list, NOW).map((p) => p.trip),
    ['T2-07:57'],
  );
  assert.deepEqual(
    cancelledPassages(list, NOW).map((p) => p.trip),
    ['T2-07:52'],
  );
  assert.equal(routeOf(list[0]), 'T2|parc des expositions');
});
