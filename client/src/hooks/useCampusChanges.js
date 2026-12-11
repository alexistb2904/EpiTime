import { useEffect, useMemo, useState } from "react";
import { buildCampusIndex, computeCampusChanges, getLastCampus } from "../../../shared/src/campus.ts";
import { fetchApi } from "../utils/api";
import { cacheGet, cacheSet } from "../utils/cacheStore";
import { buildCalendarFilterParams } from "../utils/calendarFilters";

const LOCATIONS_CACHE_KEY = "zeus_cached_locations";
const LOOKBACK_DAYS = 14;
const DAY_MS = 86_400_000;
const isActive = (event) => !(event.isCancelled || event.isCanceled);
const dayKey = (date) => date.toDateString();

/**
 * Changements de campus de la semaine affichée, rangés par jour (clé : `date.toDateString()`).
 * Le campus de départ est celui du dernier cours des deux semaines précédentes, pour qu'un lundi
 * sur le même campus que le vendredi d'avant ne soit pas signalé.
 */
export function useCampusChanges({ zeusToken, events, weekStart, filters, hasFilter, rooms }) {
	const [locations, setLocations] = useState([]);
	const [lookback, setLookback] = useState({ key: "", events: null });

	useEffect(() => {
		if (!zeusToken) return;
		let alive = true;
		cacheGet(LOCATIONS_CACHE_KEY).then((cached) => {
			if (alive && Array.isArray(cached) && cached.length) setLocations(cached);
		});
		fetchApi("/api/locations", { headers: { Authorization: `Bearer ${zeusToken}` } })
			.then((res) => (res.ok ? res.json() : null))
			.then((data) => {
				if (!alive || !Array.isArray(data) || !data.length) return;
				setLocations(data);
				cacheSet(LOCATIONS_CACHE_KEY, data);
			})
			.catch(() => {});
		return () => {
			alive = false;
		};
	}, [zeusToken]);

	const start = new Date(weekStart.getTime() - LOOKBACK_DAYS * DAY_MS);
	const params = buildCalendarFilterParams(filters);
	params.set("start", start.toISOString());
	params.set("end", weekStart.toISOString());
	const lookbackKey = hasFilter ? params.toString() : "";

	useEffect(() => {
		if (!zeusToken || !lookbackKey) return;
		let alive = true;
		const cacheKey = `zeus_campus_lookback_${lookbackKey}`;
		const apply = (items) => alive && Array.isArray(items) && setLookback({ key: lookbackKey, events: items });
		(async () => {
			try {
				const res = await fetchApi(`/api/events?${lookbackKey}`, { headers: { Authorization: `Bearer ${zeusToken}` } });
				const data = res.ok ? await res.json() : null;
				if (Array.isArray(data)) {
					apply(data);
					cacheSet(cacheKey, data);
					return;
				}
			} catch {
				// Hors ligne : on garde le dernier résultat enregistré.
			}
			const cached = await cacheGet(cacheKey);
			if (Array.isArray(cached)) apply(cached);
		})();
		return () => {
			alive = false;
		};
	}, [zeusToken, lookbackKey]);

	const index = useMemo(() => buildCampusIndex(locations, rooms), [locations, rooms]);

	return useMemo(() => {
		// Tant que les semaines précédentes ne sont pas connues, on ne signale pas le premier campus.
		const previousCampus = lookback.key === lookbackKey && lookback.events ? getLastCampus(lookback.events, index, isActive) : undefined;
		return computeCampusChanges(events, index, { previousCampus, isActive, dayKey });
	}, [events, index, lookback, lookbackKey]);
}
