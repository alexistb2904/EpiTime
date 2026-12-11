import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// La logique vit dans shared/src/campus.ts (testée là-bas) ; l'app native en garde une copie
// parce que Metro ne lit pas le dossier shared. Seul le commentaire d'en-tête peut différer.
test("utils/campus.ts reste identique à shared/src/campus.ts", () => {
	const body = (path) =>
		readFileSync(new URL(path, import.meta.url), "utf8")
			.split("\n")
			.filter((line) => !line.startsWith("// Copie miroir"))
			.join("\n");
	assert.equal(body("./campus.ts"), body("../../../shared/src/campus.ts"));
});
