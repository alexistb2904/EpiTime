import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const HOUR = 3_600_000;
const token = (email) => `x.${Buffer.from(JSON.stringify({ email, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.y`;
const course = (id, extra = {}) => ({
	idReservation: id,
	name: `Cours ${id}`,
	startDate: new Date(Date.now() + 24 * HOUR).toISOString(),
	endDate: new Date(Date.now() + 26 * HOUR).toISOString(),
	groups: [{ id: 10, name: "A" }],
	rooms: [{ name: "S1" }],
	...extra,
});

const listen = async (handler) => {
	const server = http.createServer(handler);
	server.listen(0);
	await once(server, "listening");
	return server;
};

const readBody = async (req) => {
	let body = "";
	for await (const chunk of req) body += chunk;
	return body ? JSON.parse(body) : null;
};

test("Expo tickets refused by Expo are logged and reported instead of being counted as sent", async (t) => {
	let zeusEvents = [];
	const expoMessages = [];
	const zeus = await listen((req, res) => {
		res.setHeader("Content-Type", "application/json");
		res.end(JSON.stringify(req.url.startsWith("/api/reservation/filter/displayable") ? zeusEvents : []));
	});
	// Expo answers HTTP 200 but refuses every message, as it does when the FCM credentials are missing.
	const expo = await listen(async (req, res) => {
		const messages = await readBody(req);
		expoMessages.push(...messages);
		res.setHeader("Content-Type", "application/json");
		res.end(
			JSON.stringify({
				data: messages.map(() => ({ status: "error", message: "Unable to retrieve the FCM server key", details: { error: "InvalidCredentials" } })),
			})
		);
	});
	const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "epitime-expo-errors-"));
	const port = 3990 + Math.floor(Math.random() * 9);
	const server = spawn(process.execPath, ["server.js"], {
		cwd: import.meta.dirname,
		env: {
			...process.env,
			NODE_ENV: "test",
			PORT: String(port),
			DATA_DIR: dataDir,
			ZEUS_BASE: `http://127.0.0.1:${zeus.address().port}`,
			EXPO_PUSH_API_URL: `http://127.0.0.1:${expo.address().port}/push/send`,
			EXPO_PUSH_RECEIPTS_API_URL: `http://127.0.0.1:${expo.address().port}/push/getReceipts`,
			VAPID_PUBLIC_KEY: "",
			VAPID_PRIVATE_KEY: "",
		},
	});
	t.after(() => {
		server.kill();
		zeus.close();
		expo.close();
		fs.rmSync(dataDir, { recursive: true, force: true });
	});
	let output = "";
	server.stdout.on("data", (chunk) => (output += chunk));
	server.stderr.on("data", (chunk) => (output += chunk));
	while (!output.includes("En ligne")) {
		if (server.exitCode !== null) assert.fail(output);
		await new Promise((resolve) => setTimeout(resolve, 50));
	}

	const user = "android@epita.fr";
	const api = async (route, { method = "POST", body } = {}) => {
		const res = await fetch(`http://127.0.0.1:${port}${route}`, {
			method,
			headers: { "Content-Type": "application/json", Authorization: `Bearer ${token(user)}`, "X-User-ID": user },
			body: body === undefined ? undefined : JSON.stringify(body),
		});
		return { status: res.status, json: await res.json() };
	};
	const settings = { enabled: true, minutesBefore: 15, selectedDays: [0, 1, 2, 3, 4, 5, 6], notificationType: "both", changeDetectionEnabled: true, changeDetectionWindowDays: 3 };
	const subscribe = await api("/api/mobile/subscribe", {
		body: { expoPushToken: "ExponentPushToken[android]", userId: user, groups: [10], settings, platform: "android", changePush: true },
	});
	assert.equal(subscribe.status, 200);

	// The test push reports the refusal instead of success.
	const testPush = await api("/api/mobile/notify-test", { body: { userId: user } });
	assert.equal(testPush.status, 200);
	assert.deepEqual([testPush.json.success, testPush.json.sent, testPush.json.total], [false, 0, 1]);
	assert.deepEqual(testPush.json.errors, [{ code: "InvalidCredentials", message: "Unable to retrieve the FCM server key" }]);
	assert.match(output, /Expo push: 1\/1 ticket\(s\) en erreur : InvalidCredentials x1 \(Unable to retrieve the FCM server key\)/);

	// A schedule change counts only the messages Expo accepted.
	const fetchSchedule = () =>
		api(`/api/events?start=${new Date(Date.now() - HOUR).toISOString()}&end=${new Date(Date.now() + 7 * 24 * HOUR).toISOString()}&groups=10`, { method: "GET" });
	zeusEvents = [course(1)];
	assert.equal((await fetchSchedule()).status, 200);
	zeusEvents = [course(1, { isCancelled: true })];
	assert.equal((await fetchSchedule()).status, 200);
	for (let i = 0; i < 40 && !output.includes("Changements de planning"); i++) await new Promise((resolve) => setTimeout(resolve, 50));
	assert.match(output, /Changements de planning: 1 détecté\(s\), 0 web, 0\/1 mobile accepté\(s\) par Expo/);
	assert.equal(expoMessages.filter((message) => message.data?.type === "course-change").length, 1);
});
