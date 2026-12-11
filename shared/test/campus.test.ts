process.env.TZ = "Europe/Paris";
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCampusIndex, campusShortLabel, computeCampusChanges, getEventCampus, getLastCampus, type CampusLocationNode } from "../src/campus.ts";

const LOCATIONS: CampusLocationNode[] = [
	{
		id: 2,
		name: "kremlin-bicetre",
		type: "location",
		children: [
			{ id: 9, name: "voltaire", type: "location", children: [{ id: 101, name: "KB-604", type: "room" }] },
			{ id: 7, name: "paritalie", type: "location", children: [] },
		],
	},
	{ id: 12, name: "villejuif", type: "location", children: [{ id: 201, name: "VA-101", type: "room" }] },
	{ id: 13, name: "Distanciel", type: "location", children: [{ id: 301, name: "Teams", type: "room" }] },
];
const index = buildCampusIndex(LOCATIONS, [{ id: 102, name: "Paritalie 2ème", idLocation: 7 }]);
const dayKey = (date: Date) => date.toDateString();
const ev = (startDate: string, roomId?: number, extra = {}) => ({ startDate, rooms: roomId ? [{ id: roomId, name: `#${roomId}` }] : [], ...extra });

test("index salles : arbre des lieux, liste des salles et lieux ignorés", () => {
	assert.equal(index.get("101"), "Kremlin-Bicêtre");
	assert.equal(index.get("102"), "Kremlin-Bicêtre");
	assert.equal(index.get("201"), "Villejuif");
	assert.equal(index.has("301"), false);
	assert.equal(getEventCampus({ startDate: "", rooms: [{ name: "KB 401" }] }, new Map()), "Kremlin-Bicêtre");
	assert.equal(getEventCampus({ startDate: "", rooms: [{ id: 999, name: "Amphi 0" }] }, index), null);
});

test("abréviations", () => {
	assert.equal(campusShortLabel("Kremlin-Bicêtre"), "KB");
	assert.equal(campusShortLabel("Villejuif"), "VJ");
	assert.equal(campusShortLabel("La Défense"), "LD");
	assert.equal(campusShortLabel("Lyon Vaise"), "LV");
});

test("seuls les changements sont signalés, y compris en cours de journée", () => {
	const events = [
		ev("2026-12-14T09:00:00+01:00", 101),
		ev("2026-12-14T14:00:00+01:00", 102),
		ev("2026-12-15T09:00:00+01:00", 101),
		ev("2026-12-16T09:00:00+01:00", 201),
		ev("2026-12-16T13:00:00+01:00", 301), // en ligne : ignoré
		ev("2026-12-17T09:00:00+01:00", 201, { isCancelled: true }),
		ev("2026-12-17T11:00:00+01:00", 201),
		ev("2026-12-17T14:00:00+01:00", 101),
	];
	const changes = computeCampusChanges(events, index, { previousCampus: "Kremlin-Bicêtre", dayKey, isActive: (e) => !(e as { isCancelled?: boolean }).isCancelled });
	assert.deepEqual([...changes.keys()], [new Date("2026-12-16T09:00:00+01:00").toDateString(), new Date("2026-12-17T09:00:00+01:00").toDateString()]);
	const wed = changes.get(new Date("2026-12-16T12:00:00+01:00").toDateString())!;
	assert.deepEqual(wed, [{ campus: "Villejuif", previous: "Kremlin-Bicêtre", at: "2026-12-16T09:00:00+01:00", firstOfDay: true }]);
	const thu = changes.get(new Date("2026-12-17T12:00:00+01:00").toDateString())!;
	assert.deepEqual(thu, [{ campus: "Kremlin-Bicêtre", previous: "Villejuif", at: "2026-12-17T14:00:00+01:00", firstOfDay: false }]);
});

test("semaine précédente : en attente, inconnue ou différente", () => {
	const events = [ev("2026-12-14T09:00:00+01:00", 201), ev("2026-12-15T09:00:00+01:00", 201)];
	assert.equal(computeCampusChanges(events, index, { dayKey }).size, 0);
	assert.equal(computeCampusChanges(events, index, { previousCampus: "Villejuif", dayKey }).size, 0);
	const first = computeCampusChanges(events, index, { previousCampus: null, dayKey });
	assert.equal([...first.values()][0][0].previous, null);
	assert.equal(computeCampusChanges(events, index, { previousCampus: "Kremlin-Bicêtre", dayKey }).size, 1);
	assert.equal(getLastCampus([ev("2026-12-11T15:00:00+01:00", 101), ev("2026-12-10T09:00:00+01:00", 201)], index), "Kremlin-Bicêtre");
});
