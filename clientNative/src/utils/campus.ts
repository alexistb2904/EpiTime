// Changements de campus : sur quel campus a lieu chaque cours, et à quels moments
// on change de campus par rapport au cours précédent.
// Copie miroir de shared/src/campus.ts (Metro ne lit pas le dossier shared) : garder les deux identiques.

export type CampusLocationNode = {
	id: string | number;
	name?: string;
	type?: string;
	id_type?: number;
	id_parent?: string | number | null;
	children?: CampusLocationNode[];
};

export type CampusRoom = { id: string | number; name?: string; idLocation?: string | number | null };

export type CampusEvent = {
	startDate: string;
	isOnline?: boolean;
	rooms?: Array<{ id?: string | number; name?: string; room?: { id?: string | number; name?: string } }>;
};

/** Salle (id) → nom du campus. */
export type CampusIndex = Map<string, string>;

export type CampusChange = {
	campus: string;
	/** Campus du cours précédent ; null quand on ne le connaît pas (début de période, vacances). */
	previous: string | null;
	/** Début du premier cours sur le nouveau campus. */
	at: string;
	/** Le changement tombe sur le premier cours localisé de la journée. */
	firstOfDay: boolean;
};

// Noms affichés pour les campus dont le libellé Zeus est peu lisible.
const CAMPUS_LABELS: Record<string, string> = { "2": "Kremlin-Bicêtre", "10": "La Défense" };
// Lieux qui ne sont pas un campus où se rendre.
const NOT_A_CAMPUS = /distanc|en ligne|online|visio|teams|zoom|virtuel/i;

const normalize = (value = "") =>
	value
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, " ")
		.trim();

const SHORT_LABELS: Record<string, string> = {
	"kremlin bicetre": "KB",
	"le kremlin bicetre": "KB",
	villejuif: "VJ",
	"la defense": "LD",
	paris: "PA",
};

const isLocationNode = (node: CampusLocationNode) => (node.type || "").toLowerCase().includes("location") || node.id_type === 0;

const campusLabel = (node: CampusLocationNode) => {
	const name = (node.name || "").trim();
	if (CAMPUS_LABELS[String(node.id)]) return CAMPUS_LABELS[String(node.id)];
	if (!name) return null;
	return name.charAt(0).toUpperCase() + name.slice(1);
};

/**
 * Index salle → campus, à partir de l'arbre des lieux Zeus (avec ses salles) et, en complément,
 * de la liste des salles (idLocation). Le campus d'un lieu est son ancêtre de plus haut niveau.
 */
export function buildCampusIndex(locations: CampusLocationNode[] = [], rooms: CampusRoom[] = []): CampusIndex {
	const campusByLocation = new Map<string, string | null>();
	const index: CampusIndex = new Map();
	const walk = (nodes: CampusLocationNode[], campus: string | null | undefined) => {
		for (const node of nodes || []) {
			if (!node) continue;
			if (isLocationNode(node)) {
				const own = campus === undefined ? campusLabel(node) : campus;
				const label = own && !NOT_A_CAMPUS.test(own) ? own : null;
				campusByLocation.set(String(node.id), label);
				walk(node.children || [], label);
			} else if (campus) {
				index.set(String(node.id), campus);
			}
		}
	};
	walk(Array.isArray(locations) ? locations : [], undefined);
	for (const room of Array.isArray(rooms) ? rooms : []) {
		if (!room || index.has(String(room.id)) || room.idLocation == null) continue;
		const campus = campusByLocation.get(String(room.idLocation));
		if (campus) index.set(String(room.id), campus);
	}
	return index;
}

// Secours quand la salle n'est pas dans l'index : noms du type « KB-604 » ou « Villejuif … ».
const campusFromRoomName = (name = "") => {
	const text = normalize(name);
	if (/(^| )kb ?\d|kremlin/.test(text)) return "Kremlin-Bicêtre";
	if (/(^| )vj( |\d|$)|villejuif/.test(text)) return "Villejuif";
	return null;
};

/** Campus d'un cours, ou null (cours en ligne, salle inconnue). */
export function getEventCampus(event: CampusEvent, index: CampusIndex): string | null {
	for (const room of event.rooms || []) {
		const id = room.id ?? room.room?.id;
		const campus = (id != null && index.get(String(id))) || campusFromRoomName(room.name || room.room?.name || "");
		if (campus) return campus;
	}
	return null;
}

/** Abréviation pour les espaces étroits (bandeau des jours) : « KB », « VJ »… */
export function campusShortLabel(campus: string): string {
	const key = normalize(campus);
	if (SHORT_LABELS[key]) return SHORT_LABELS[key];
	const words = key.split(" ").filter((word) => word.length > 2);
	if (words.length >= 2) return words.slice(0, 2).map((word) => word.charAt(0)).join("").toUpperCase();
	return (words[0] || key).slice(0, 2).toUpperCase();
}

const located = <T extends CampusEvent>(events: T[], index: CampusIndex, isActive: (event: T) => boolean) =>
	events
		.filter((event) => isActive(event) && Number.isFinite(new Date(event.startDate).getTime()))
		.map((event) => ({ event, campus: getEventCampus(event, index), start: new Date(event.startDate).getTime() }))
		.filter((item): item is { event: T; campus: string; start: number } => Boolean(item.campus))
		.sort((a, b) => a.start - b.start);

/** Campus du dernier cours localisé (sert de point de départ pour la période suivante). */
export function getLastCampus<T extends CampusEvent>(events: T[], index: CampusIndex, isActive: (event: T) => boolean = () => true): string | null {
	const items = located(events, index, isActive);
	return items[items.length - 1]?.campus ?? null;
}

/**
 * Changements de campus, rangés par jour. On ne signale que les changements : plusieurs jours
 * de suite sur le même campus ne produisent rien.
 * `previousCampus` : campus avant la période. `undefined` = pas encore connu, on ne signale donc
 * pas le premier campus (évite un faux changement le temps du chargement) ; `null` = aucun cours
 * avant, le premier campus est signalé.
 */
export function computeCampusChanges<T extends CampusEvent>(
	events: T[],
	index: CampusIndex,
	options: { previousCampus?: string | null; isActive?: (event: T) => boolean; dayKey: (date: Date) => string }
): Map<string, CampusChange[]> {
	const { previousCampus, isActive = () => true, dayKey } = options;
	const byDay = new Map<string, CampusChange[]>();
	const seenDays = new Set<string>();
	let last: string | null | undefined = previousCampus;
	for (const { event, campus } of located(events, index, isActive)) {
		const key = dayKey(new Date(event.startDate));
		const firstOfDay = !seenDays.has(key);
		seenDays.add(key);
		if (last !== undefined && campus !== last) {
			byDay.set(key, [...(byDay.get(key) || []), { campus, previous: last, at: event.startDate, firstOfDay }]);
		}
		last = campus;
	}
	return byDay;
}
