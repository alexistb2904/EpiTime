import { CampusIndex, getEventCampus } from "../utils/campus";
import { ZeusEvent } from "../types";
import { getJSON, setJSON } from "./storage";
import { isEventCancelled, isEventIgnored } from "./localEvents";

// Dernier campus de chaque journée passée ou à venir (clé AAAA-MM-JJ, heure locale). Sert de point de
// départ aux écrans et widgets qui ne chargent que « à partir d'aujourd'hui » : pour savoir si le
// premier cours change de campus, il faut connaître le campus du dernier cours d'avant.
const HISTORY_KEY = "campus.dayHistory";
const KEEP_DAYS = 60;

type CampusHistory = Record<string, string>;

const localDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** Garde le campus du dernier cours localisé de chaque jour couvert par `events`. */
export async function recordCampusDays(events: ZeusEvent[], index: CampusIndex) {
	if (!index.size || !events.length) return;
	const days: CampusHistory = {};
	[...events]
		.filter((event) => !isEventCancelled(event) && !isEventIgnored(event))
		.sort((a, b) => +new Date(a.startDate) - +new Date(b.startDate))
		.forEach((event) => {
			const campus = getEventCampus(event, index);
			const start = new Date(event.startDate);
			if (campus && Number.isFinite(start.getTime())) days[localDay(start)] = campus;
		});
	if (!Object.keys(days).length) return;
	const history = await getJSON<CampusHistory>(HISTORY_KEY, {});
	const oldest = localDay(new Date(Date.now() - KEEP_DAYS * 86_400_000));
	const next = Object.fromEntries(Object.entries({ ...history, ...days }).filter(([day]) => day >= oldest));
	await setJSON(HISTORY_KEY, next);
}

/** Campus du dernier jour connu avant `date`, `undefined` si l'historique ne couvre pas cette période. */
export async function getCampusBefore(date: Date): Promise<string | undefined> {
	const history = await getJSON<CampusHistory>(HISTORY_KEY, {});
	const limit = localDay(date);
	const before = Object.keys(history)
		.filter((day) => day < limit)
		.sort();
	return before.length ? history[before[before.length - 1]] : undefined;
}
