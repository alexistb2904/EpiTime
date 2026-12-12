import assert from "node:assert/strict";
import { test } from "node:test";
import { dayMoment } from "./courseWidgetFormat.ts";

const at = (h, m = 0, day = 0) => new Date(2026, 10, 16 + day, h, m).getTime();
const course = (title, start, end) => ({ title, startMillis: start, endMillis: end });
const payload = {
	courses: [course("Maths", at(8, 30), at(10)), course("Algo", at(11), at(12, 30)), course("C", at(14), at(16)), course("Physique", at(9, 0, 1), at(10, 30, 1))],
};
const moment = (now) => {
	const m = dayMoment(payload, now);
	return m && [m.kind, m.time, m.focus.title, m.then?.title];
};

test("Ma journée : l'heure affichée suit le moment de la journée", () => {
	assert.deepEqual(moment(at(7)), ["first", at(8, 30), "Maths", undefined]);
	assert.deepEqual(moment(at(9)), ["course", at(10), "Maths", "Algo"]);
	assert.deepEqual(moment(at(10, 35)), ["break", at(11), "Algo", undefined]);
	assert.deepEqual(moment(at(15)), ["course", at(16), "C", undefined]);
	assert.deepEqual(moment(at(18)), ["later", at(9, 0, 1), "Physique", undefined]);
	assert.equal(moment(at(12, 0, 1)), null);
});
