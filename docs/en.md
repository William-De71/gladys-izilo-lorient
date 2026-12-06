# IziLo Lorient

## Overview

This integration brings **IziLo** into Gladys: the buses and boats of Lorient Agglomération (Lorient, Lanester, Plœmeur, Hennebont, Port-Louis, Gâvres…), operated by RATP Dev: the trunk lines T1a to T5, the town-centre shuttles, the boats of the harbour B1 to B5 and the buses, school runs included. It gives the **next departures, corrected in real time, with their delay**, at the stops you choose (three in the form, up to 10 more with a button), filtered by line and direction. It also follows the **traffic** of up to six lines (normal, traffic information, disrupted, heavily disrupted), from the alerts of IziLo: diversions, stops not served, works, special timetables. Each stop and each line becomes a device to show on a dashboard and to use in scenes.

The data come from the **official open data of IziLo**, published on `transport.data.gouv.fr` under the Licence Ouverte 2.0 (Etalab): no account, no key. The **timetable** (GTFS) is downloaded once a day when it changed, and kept by the integration. The **real time** (GTFS-RT) of the whole network is read in **one single request for every followed stop**, every minute by default (every 10 minutes while no stop announces anything in the next half hour, at night). The alerts are read every 5 minutes.

A departure is **followed in real time** once its trip is under way or about to leave: its estimated time and its delay are given. Before, it is the **timetable**, marked "(timetable)". **Cancelled trips** and **stops not served** (diversions) are shown.

This is a **cloud** integration: it contacts `www.data.gouv.fr` / `s3.eu-west-1.amazonaws.com` (files.orchestra.ratpdev.com) (timetable), `feed-rdla-lorient.ratpdev.com` (real time, the server of RATP Dev, the operator of the network) and `proxy.transport.data.gouv.fr` (alerts). Nothing else leaves your network.

## Requirements

- Gladys Assistant 5.3.0 or later.
- Nothing else: the open data of IziLo need no account and no key.

## Configuration

| Field             | What to enter                                                                                               |
| ----------------- | ----------------------------------------------------------------------------------------------------------- |
| Stop 1, 2, 3      | The name of the stop as written on it ("Merville", "Gare d'Echanges") or the id of a platform ("MERV1").    |
| Line              | Only this line: "T2", "31", "B4" or "Navette 1". Empty: every line of the stop.                             |
| Direction         | Only the destinations holding these words: "Parc des Expositions", "Les Pins \| Kerguillette". Empty: both. |
| Followed lines    | The lines whose traffic you follow, six at most: "T1a, T2, B4, Navette 1".                                  |
| Real-time reading | Every 30 seconds, every minute, every 2 minutes or every 5 minutes.                                         |
| Language of texts | Names of the devices, summaries and outputs of the scenes. Stop names and traffic messages stay in French.  |

A stop gathers the platforms of one name in one place: "Merville" (platforms MERV and MERV1) gives both directions of the lines calling there. The bays of the main hub, "Gare d'Echanges - Quai A" to "Quai D", make one stop, "Gare d'Echanges". When the same name exists in several places ("Kerihuel", in four places), they are several stops: then type the id of one of its platforms, or its code ("kerihuel-2"). Platform ids are words ("GARE", "MERV1", "GE-B"): type them as written, or in lower case only when they hold a digit or a dash ("merv1", "ge-b"); "gare" alone is read as a stop name. The **Find a stop** button gives the stops holding a few words, with the ids of their platforms and their lines ("Gare d'Echanges [GE-A, GE-B, GE-C, GE-D] → T1a, T1b, T2, T3, …"), and the code to type when the name exists in several places ("Kerihuel (kerihuel-2) [KHUEL] → 358"). A few words are enough when one stop only holds them. **Test the connection** asks for the timetable again and reads each stop and each line at once.

A line is written as on the vehicle: "T2", "ligne T4a", "31", "40E" (school runs). The boats are "B1" to "B5" ("bateau 4" works too), the town-centre shuttles "Navette 1" and "Navette 2" ("N1" works too). "T1" alone is ambiguous: type "T1a" or "T1b".

More stops than the three of the form (home, work, school…): **Add a stop** takes the same three fields — stop, line, direction — and follows up to 10 more stops. **List the stops** shows every followed stop, numbered; **Remove a stop** takes that number (or the name). The added stops are kept in the configuration of Gladys, so in its backups.

## Usage

### Devices

In the **Discover** tab, create the devices you want:

- **IziLo \<stop\>**, e.g. "IziLo Merville (T2 → Parc des Expositions)" or "IziLo Gare d'Echanges": the next departure as text ("T2 → Parc des Expositions · 3 min (+2 min late)"), the wait of the next departure and of the following one (minutes), and the delay of the next one (minutes, published only when it is followed in real time);
- **IziLo line T2**, **IziLo boat B4**, **IziLo Navette 1**…: the traffic as text ("Disrupted traffic: Ligne B4 : Travaux embarcadère de Gâvres du 19/10 au 18/12") and the number of traffic messages under way.

At night, without a departure in the next three hours, the device gives the first departure of the morning.

### Traffic

IziLo publishes **alerts**: a title, a text, the lines concerned and their periods ("Travaux Plœmeur : adaptation du réseau du 16/11 au 18/12" for the T4, T4a, T4b, 37 and 206). The state of a line comes from its heaviest alert under way: **heavily disrupted** for an interruption, **disrupted** for a diversion, stops not served, a reduced service or delays, **traffic information** otherwise (a new stop, special timetables); **normal** without an alert. An alert starting in the next three days is shown as "coming". An alert counts during one of the periods IziLo publishes. The alerts of the on-demand zones IZI+ name no line of the timetable: no line shows them.

### Dashboard widgets

![IziLo departures widget at Merville and IziLo traffic widget of the lines (generated illustration, not a screenshot)](https://raw.githubusercontent.com/William-De71/gladys-izilo-lorient/main/docs/assets/widgets.en.png)

- **IziLo departures**: the next departures of a stop, compact. One row per line and destination, with its next two departures, each with its unit ("2 min · 17 min"; the time beyond an hour of wait: "23:55 · 00:05"). A departure of another day gives its day ("tomorrow 05:30") and is then shown alone. The trips cancelled in the next hour and the stops not served are shown ("7 min · cancelled 22:58 · 22 min") and turn the row orange, like a delay of 5 minutes or more. When a row is too long, the departure after goes first, then the cancellations: the next departure always stays. The **Routes shown** setting sets the number of rows. Choose a followed stop, or type any stop (and a line) in the widget settings. With **Several stops**, a widget shows several stop devices: the ones of one stop are merged under its name; for different stops, each stop starts with a row of its name.
- **IziLo traffic**: the state of each line, then the alerts under way and the ones of the next three days, with their period. Tap a card for the full text. The followed lines, the ones typed in the settings, or the trunk lines T1a, T1b, T2, T3, T4 and T5 when you follow none.

### Scenes

Triggers, once per change (the first reading is only a baseline):

- **IziLo: departure soon**: a departure of a followed stop leaves in 2, 3, 5, 10, 15 or 20 minutes, counted on its real-time estimate.
- **IziLo: departure cancelled**: a trip of the next hour at a followed stop is cancelled, or does not serve the stop.
- **IziLo: line disrupted**: a followed line becomes disrupted or heavily disrupted.
- **IziLo: back to normal**: no disruption under way on the line any more.
- **IziLo: new traffic message**: IziLo publishes an alert about a followed line, under way or coming.

Each gives a ready-made sentence, `{{triggerEvent.data.summary}}`, and its values (line, destination, time, delay, title, text, start and end…). The actions **IziLo: next departures** and **IziLo: traffic of a line** return the same kind of values, to put in a message or to test in a condition.

Examples:

- When the T2 at Merville leaves in 5 minutes → send a notification to your phone.
- When the boat B4 is disrupted → send the summary in a message.
- Every weekday at 7:30 → read the next departures of Gare d'Echanges and have the kitchen speaker announce them.

### Transport

Cloud only: the data come from the internet. The timetable once a day, the real time of the whole network in one request, the alerts every 5 minutes.

## Troubleshooting

- **"Unknown or ambiguous"**: use **Find a stop**, then copy the exact name or a platform id (a name found in several places needs a platform id or its code, "kerihuel-2"); for a line, its name as on the vehicle ("T2", "B4", "Navette 1"); "T1" alone is ambiguous ("T1a" or "T1b").
- **"(timetable)" after a departure**: the trip is not followed in real time yet: the feed of RATP Dev only holds the trips under way or about to leave; the time is the one of the timetable. At night, while no vehicle runs, the feed is empty and every departure shows the timetable: this is normal.
- **No departure in the typed direction**: the destinations are the ones written on the vehicles ("Parc des Expositions", "Les Pins", "Pen Mané"); empty the direction to see them all.
- **"The open data of IziLo do not answer"**: the integration tries again at each reading; meanwhile, the departures come from the timetable kept. The real time comes from RATP Dev, the timetable from data.gouv.fr and the alerts through the proxy of transport.data.gouv.fr: one can answer while another does not.
- **To report a problem**: press **Diagnostic**, then copy the lines starting with "IziLo diagnostic" from the Logs tab into a GitHub issue or a reply on the forum, with the versions of Gladys and of the integration.
