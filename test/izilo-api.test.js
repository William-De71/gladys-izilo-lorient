import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  createIziloClient,
  USER_AGENT,
  GTFS_URL,
  TRIP_UPDATES_URL,
  ALERTS_URL,
} from '../src/izilo-api.js';
import {
  fakeIzilo,
  LAST_MODIFIED,
  GTFS_ZIP,
  GTFS_URL as TEST_GTFS_URL,
  TRIP_UPDATES_URL as TEST_TRIP_UPDATES_URL,
  ALERTS_URL as TEST_ALERTS_URL,
} from './helpers/fixtures.js';

const urls = {
  gtfsUrl: TEST_GTFS_URL,
  tripUpdatesUrl: TEST_TRIP_UPDATES_URL,
  alertsUrl: TEST_ALERTS_URL,
};

test('the official feeds of IziLo by default', () => {
  // The stable link of data.gouv.fr (a redirection to the current zip), the
  // feed of the SAEIV of RATP Dev, the alerts through transport.data.gouv.fr.
  assert.equal(
    GTFS_URL,
    'https://www.data.gouv.fr/api/1/datasets/r/c32dc40b-3538-4796-a6c6-fd239d6c1364',
  );
  assert.equal(TRIP_UPDATES_URL, 'https://feed-rdla-lorient.ratpdev.com/GTFS-RT');
  assert.equal(
    ALERTS_URL,
    'https://proxy.transport.data.gouv.fr/resource/ctrl-lorient-gtfs-rt-alerts',
  );
  assert.match(USER_AGENT, /^gladys-izilo-lorient\//);
});

test('the timetable, then 304 while unchanged; the feeds decoded', async () => {
  const fetch = fakeIzilo();
  const api = createIziloClient({ fetch, ...urls });
  const answer = await api.gtfs();
  assert.equal(answer.lastModified, LAST_MODIFIED);
  assert.equal(answer.zip.length, GTFS_ZIP.length);
  assert.equal(await api.gtfs(LAST_MODIFIED), null);
  assert.equal((await api.tripUpdates()).tripUpdates.length, 189);
  assert.equal((await api.alerts()).alerts.length, 6);
  assert.deepEqual(api.requests.byEndpoint, { gtfs: 2, trip_updates: 1, alerts: 1 });
  assert.equal(api.requests.notModified, 1);
  assert.deepEqual(
    fetch.calls.map((call) => call.path),
    [TEST_GTFS_URL, TEST_GTFS_URL, TEST_TRIP_UPDATES_URL, TEST_ALERTS_URL],
  );
});

test('errors: unreachable, busy, invalid', async () => {
  const fetch = fakeIzilo();
  const api = createIziloClient({ fetch, ...urls });
  fetch.state.fail = 'network';
  await assert.rejects(api.tripUpdates(), { kind: 'unreachable', message: 'ECONNREFUSED' });
  fetch.state.fail = 503;
  await assert.rejects(api.alerts(), { kind: 'busy', status: 503 });
  fetch.state.fail = 404;
  await assert.rejects(api.gtfs(), { kind: 'invalid' });
  fetch.state.fail = null;
  fetch.state.tripUpdates = Buffer.from('<html>oops</html>');
  await assert.rejects(api.tripUpdates(), { kind: 'invalid' });
  assert.equal(api.requests.failed, 4);
});
