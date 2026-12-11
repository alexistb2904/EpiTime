import { useEffect, useMemo, useState } from "react";
import { getEvents, getLocations } from "../services/api";
import { hasEventsCacheQuery, type EventsCacheQuery } from "../services/eventsCache";
import { isEventCancelled, isEventIgnored } from "../services/localEvents";
import { recordCampusDays } from "../services/campusHistory";
import { readCachedSchedule } from "../services/scheduleRepository";
import { getJSON, setJSON } from "../services/storage";
import { LocationNode, Room, ZeusEvent } from "../types";
import { buildCampusIndex, CampusChange, computeCampusChanges, getLastCampus } from "../utils/campus";

// Même clé que la liste des lieux du filtre « Salles » : un seul cache pour l'arbre des lieux.
const LOCATIONS_CACHE_KEY = "filterOptions.locations";
const LOOKBACK_WEEKS = 2;
const NO_ROOMS: Room[] = [];
const isActive = (event: ZeusEvent) => !isEventCancelled(event) && !isEventIgnored(event);

const shiftDays = (date: Date, days: number) => {
	const next = new Date(date);
	next.setDate(next.getDate() + days);
	return next;
};

/** Cours des deux semaines avant `rangeStart` : réseau d'abord, sinon les semaines déjà enregistrées. */
async function loadLookbackEvents(weekStart: Date, query: EventsCacheQuery): Promise<ZeusEvent[] | null> {
	try {
		const events = await getEvents(shiftDays(weekStart, -7 * LOOKBACK_WEEKS), weekStart, query);
		if (Array.isArray(events)) return events;
	} catch {
		// Hors ligne : on retombe sur le cache.
	}
	const weeks = await Promise.all(
		Array.from({ length: LOOKBACK_WEEKS }, (_, index) => {
			const end = shiftDays(weekStart, -7 * index);
			return readCachedSchedule(shiftDays(end, -7), end, query, false).catch(() => null);
		})
	);
	const cached = weeks.filter((week) => week?.cacheHit);
	return cached.length ? cached.flatMap((week) => week!.visibleEvents) : null;
}

/**
 * Changements de campus des cours affichés (à partir de `rangeStart`), rangés par jour (clé : `dayKey`).
 * Le campus de départ est celui du dernier cours des deux semaines précédentes : un lundi sur le
 * même campus que le vendredi d'avant n'est pas signalé.
 */
export function useCampusChanges({
	events,
	rangeStart,
	query,
	rooms = NO_ROOMS,
	dayKey,
}: {
	events: ZeusEvent[];
	rangeStart: Date;
	query: EventsCacheQuery;
	rooms?: Room[];
	dayKey: (date: Date) => string;
}): Map<string, CampusChange[]> {
	const weekStart = rangeStart;
	const [locations, setLocations] = useState<LocationNode[]>([]);
	const [lookback, setLookback] = useState<{ key: string; events: ZeusEvent[] | null }>({ key: "", events: null });

	useEffect(() => {
		let alive = true;
		getJSON<LocationNode[]>(LOCATIONS_CACHE_KEY, [])
			.then((cached) => {
				if (alive && cached.length) setLocations((current) => (current.length ? current : cached));
			})
			.catch(() => {});
		getLocations()
			.then((items) => {
				if (!alive || !items?.length) return;
				setLocations(items);
				void setJSON(LOCATIONS_CACHE_KEY, items).catch(() => {});
			})
			.catch(() => {});
		return () => {
			alive = false;
		};
	}, []);

	const lookbackKey = hasEventsCacheQuery(query) ? `${weekStart.toISOString()}|${JSON.stringify(query)}` : "";
	useEffect(() => {
		if (!lookbackKey) return;
		let alive = true;
		loadLookbackEvents(weekStart, query).then((items) => {
			if (alive) setLookback({ key: lookbackKey, events: items });
		});
		return () => {
			alive = false;
		};
		// lookbackKey résume weekStart et query.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [lookbackKey]);

	const index = useMemo(() => buildCampusIndex(locations, rooms), [locations, rooms]);

	// Historique partagé avec les widgets, qui ne voient que les cours à partir d'aujourd'hui.
	useEffect(() => {
		if (!index.size) return;
		const known = lookback.key === lookbackKey && lookback.events ? lookback.events : [];
		void recordCampusDays([...known, ...events], index).catch(() => {});
	}, [events, index, lookback, lookbackKey]);

	return useMemo(() => {
		// Semaines précédentes inconnues (chargement, hors ligne sans cache) : on ne signale pas le premier campus.
		const previousCampus = lookback.key === lookbackKey && lookback.events ? getLastCampus(lookback.events, index, isActive) : undefined;
		return computeCampusChanges(events, index, { previousCampus, isActive, dayKey });
	}, [dayKey, events, index, lookback, lookbackKey]);
}
