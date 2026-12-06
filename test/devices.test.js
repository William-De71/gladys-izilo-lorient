// The traps of the Gladys core that the fake Gladys does not catch
// (community feedback, thread 11005): a device is only polled with
// should_poll AND poll_frequency, every feature needs min / max / read_only /
// has_feedback, a wrong category / type pair shows no icon nor label, and a
// single invalid field rejects the whole discovery batch.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';

import {
  stopKey,
  followedName,
  idsOf,
  parseExternalId,
  buildStopDevice,
  buildStopStates,
  buildLineDevice,
  buildLineStates,
  lineStatusText,
  DEVICE_TYPES,
} from '../src/device.js';
import { parseTraffic, lineTraffic } from '../src/traffic.js';
import { LANGUAGES } from '../src/i18n.js';
import { fakeGladys, NOW, TZ, passage, rawAlert } from './helpers/fixtures.js';

const MERVILLE_T2 = {
  stop: { code: 'merville', name: 'Merville' },
  line: { id: 'T2', name: 'T2', mode: 'bus' },
  direction: 'Parc des Expositions',
};
MERVILLE_T2.key = stopKey(MERVILLE_T2.stop, MERVILLE_T2.line, MERVILLE_T2.direction);
MERVILLE_T2.name = followedName(MERVILLE_T2);
const GARE = {
  stop: { code: 'gare-d-echanges', name: "Gare d'Echanges" },
  line: null,
  direction: '',
};
GARE.key = stopKey(GARE.stop, null, '');
GARE.name = followedName(GARE);
const LT2 = { id: 'T2', name: 'T2', mode: 'bus' };
const L31 = { id: '31', name: '31', mode: 'bus' };
const NAV = { id: 'NCV1', name: 'Navette 1', mode: 'bus' };
const B4 = { id: 'B4', name: 'B4', mode: 'boat' };
const PASSAGES = [
  passage({ time: '08:00', delay: 1 }),
  passage({ time: '08:15', delay: 0 }),
  passage({ time: '07:55', line: '31', destination: 'Parc des Expositions' }),
];
const forStop = (list) => list.filter((entry) => entry.lineId === 'T2').sort((a, b) => a.at - b.at);
const traffic = parseTraffic({
  alerts: [
    rawAlert(),
    rawAlert({
      id: 'info-shuttle',
      routeIds: ['NCV1'],
      effect: 7,
      header: 'Horaires de Noël',
      description: 'Le samedi 19 décembre, la Navette 1 circule jusqu’à 21 h.',
    }),
  ],
});

const devices = (language) => [
  buildStopDevice(fakeGladys, MERVILLE_T2, language),
  buildStopDevice(fakeGladys, GARE, language),
  buildLineDevice(fakeGladys, LT2, language),
  buildLineDevice(fakeGladys, NAV, language),
  buildLineDevice(fakeGladys, L31, language),
  buildLineDevice(fakeGladys, B4, language),
];

// Pairs with an icon and a label in the Gladys front (front/src/utils/consts.js).
const PAIRS = [
  [DEVICE_FEATURE_CATEGORIES.TEXT, DEVICE_FEATURE_TYPES.TEXT.TEXT, undefined],
  [
    DEVICE_FEATURE_CATEGORIES.DURATION,
    DEVICE_FEATURE_TYPES.DURATION.INTEGER,
    DEVICE_FEATURE_UNITS.MINUTES,
  ],
  [DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR, DEVICE_FEATURE_TYPES.SENSOR.INTEGER, undefined],
];

test('devices are never polled by Gladys: the integration has its own timer', () => {
  for (const device of devices('en')) {
    assert.equal(device.should_poll, false, device.external_id);
    assert.equal(device.poll_frequency, undefined);
  }
});

test('every feature carries min, max, read_only and has_feedback, in every language', () => {
  for (const language of LANGUAGES) {
    for (const device of devices(language)) {
      for (const feature of device.features) {
        for (const key of ['min', 'max']) {
          assert.equal(typeof feature[key], 'number', `${feature.external_id}.${key}`);
        }
        assert.ok(feature.min <= feature.max, feature.external_id);
        assert.equal(feature.read_only, true, feature.external_id);
        assert.equal(feature.has_feedback, false, feature.external_id);
        assert.ok(feature.name.length > 0 && feature.name.length <= 255);
      }
      const names = new Set(device.features.map((feature) => feature.name));
      assert.equal(names.size, device.features.length, 'every feature has its own name');
    }
  }
});

test('category / type / unit pairs known to the Gladys front, from the SDK constants', () => {
  for (const feature of devices('en').flatMap((device) => device.features)) {
    assert.ok(
      PAIRS.some(
        ([category, type, unit]) =>
          feature.category === category && feature.type === type && feature.unit === unit,
      ),
      `${feature.external_id}: ${feature.category}/${feature.type}/${feature.unit}`,
    );
  }
});

test('ids from the code of the stop, the line name and the direction; read back', () => {
  const [merville, gare, lineT2, shuttle, line31, boat] = devices('fr');
  assert.equal(merville.external_id, 'ext:izilo-lorient:stop:merville_t2_parc-des-expositions');
  assert.equal(merville.name, 'IziLo Merville (T2 → Parc des Expositions)');
  assert.equal(gare.external_id, 'ext:izilo-lorient:stop:gare-d-echanges');
  assert.equal(gare.name, "IziLo Gare d'Echanges");
  // The line name ("Navette 1"), never the route id ("NCV1").
  assert.deepEqual(
    [lineT2.external_id, lineT2.name],
    ['ext:izilo-lorient:line:t2', 'IziLo ligne T2'],
  );
  assert.deepEqual(
    [shuttle.external_id, shuttle.name],
    ['ext:izilo-lorient:line:navette-1', 'IziLo Navette 1'],
  );
  assert.deepEqual(
    [line31.external_id, line31.name],
    ['ext:izilo-lorient:line:31', 'IziLo ligne 31'],
  );
  assert.deepEqual([boat.external_id, boat.name], ['ext:izilo-lorient:line:b4', 'IziLo bateau B4']);
  assert.deepEqual(
    devices('de')
      .slice(2, 6)
      .map((device) => device.name),
    ['IziLo Linie T2', 'IziLo Navette 1', 'IziLo Linie 31', 'IziLo Boot B4'],
  );
  assert.equal(devices('en')[5].name, 'IziLo boat B4');
  assert.deepEqual(parseExternalId('ext:izilo-lorient:stop:gare-d-echanges:wait'), {
    type: 'stop',
    key: 'gare-d-echanges',
  });
  assert.deepEqual(parseExternalId('ext:izilo-lorient:line:navette-1'), {
    type: 'line',
    key: 'navette-1',
  });
  assert.equal(parseExternalId('something'), null);
  // Other accents or case in the direction: the same device.
  assert.equal(
    stopKey(MERVILLE_T2.stop, MERVILLE_T2.line, 'PARC DES EXPOSITIONS'),
    MERVILLE_T2.key,
  );
  assert.deepEqual(
    merville.params.map((param) => [param.name, param.value]),
    [
      ['IZILO_STOP', 'Merville'],
      ['IZILO_LINE', 'T2'],
      ['IZILO_DIRECTION', 'Parc des Expositions'],
    ],
  );
});

test('stop states: the next passage, the two waits and the delay', () => {
  const states = buildStopStates(fakeGladys, MERVILLE_T2, forStop(PASSAGES), {
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  const byKey = Object.fromEntries(
    states.map((s) => [s.device_feature_external_id.split(':').pop(), s.state ?? s.text]),
  );
  // 07:46:24: the T2 of 08:00, 1 min late (08:01), then the one of 08:15.
  assert.equal(byKey.wait, 14);
  assert.equal(byKey.following, 28);
  assert.equal(byKey.delay, 1);
  assert.equal(byKey.next, 'T2 → Parc des Expositions · 14 min (+1 min de retard)');
  // The timetable only: no delay published, the text says it.
  const scheduled = buildStopStates(
    fakeGladys,
    MERVILLE_T2,
    [passage({ time: '07:52', realtime: false })],
    { language: 'en', now: NOW, timeZone: TZ },
  );
  assert.deepEqual(
    scheduled.map((s) => s.device_feature_external_id.split(':').pop()),
    ['next', 'wait'],
  );
  assert.equal(scheduled[0].text, 'T2 → Parc des Expositions · 5 min (timetable)');
  // A first trip of the next service day says its day, like the widget.
  const morning = buildStopStates(
    fakeGladys,
    MERVILLE_T2,
    [passage({ time: '30:50', realtime: false })],
    { language: 'fr', now: NOW, timeZone: TZ },
  );
  assert.equal(morning[0].text, 'T2 → Parc des Expositions · demain 06:50 (théorique)');
  // Nothing announced: the waits are left untouched.
  const empty = buildStopStates(fakeGladys, GARE, [], { language: 'es', now: NOW });
  assert.deepEqual(
    empty.map((s) => s.text),
    ['Ningún paso anunciado'],
  );
});

test('line states: the state with the title of the heaviest message, the count', () => {
  assert.deepEqual(
    buildLineStates(fakeGladys, LT2, lineTraffic(traffic, 'T2', NOW), 'fr').map(
      (s) => s.text ?? s.state,
    ),
    ['Trafic perturbé : LORIENT / Ligne T2 : travaux rue de Merville', 1],
  );
  assert.deepEqual(
    buildLineStates(fakeGladys, L31, lineTraffic(traffic, '31', NOW), 'en').map(
      (s) => s.text ?? s.state,
    ),
    ['Normal traffic', 0],
  );
  const [status] = buildLineStates(fakeGladys, NAV, lineTraffic(traffic, 'NCV1', NOW), 'de');
  assert.equal(status.text, 'Verkehrsinformation: Horaires de Noël');
  assert.equal(lineStatusText({ state: 'major', messages: [] }, 'es'), 'Tráfico muy alterado');
});

test('the discovery batch and the states pass the checks of the fake host API', async (t) => {
  const gladys = createFakeGladys({});
  t.after(() => gladys.fake.shutdown());
  await gladys.connect();
  for (const language of LANGUAGES) {
    await gladys.publishDiscoveredDevices([
      buildStopDevice(gladys, MERVILLE_T2, language),
      buildLineDevice(gladys, LT2, language),
    ]);
  }
  const [stop, line] = gladys.fake.discoveredDevices;
  await gladys.fake.deviceCreated(stop);
  await gladys.fake.deviceCreated(line);
  await gladys.publishStates(
    buildStopStates(gladys, MERVILLE_T2, forStop(PASSAGES), { language: 'en', now: NOW }),
  );
  await gladys.publishStates(buildLineStates(gladys, LT2, lineTraffic(traffic, 'T2', NOW), 'en'));
  assert.equal(idsOf(gladys, DEVICE_TYPES.STOP, MERVILLE_T2.key).device, stop.external_id);
  assert.equal(idsOf(gladys, DEVICE_TYPES.LINE, 'T2').device, line.external_id);
  assert.equal(gladys.fake.lastState(`${stop.external_id}:wait`), 14);
  assert.equal(gladys.fake.lastState(`${line.external_id}:messages`), 1);
});
