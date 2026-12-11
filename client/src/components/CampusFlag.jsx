import React from "react";
import { MapPin } from "lucide-react";
import { campusShortLabel } from "../../../shared/src/campus.ts";

const time = (iso) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/** Phrase complète, pour les lecteurs d'écran et l'infobulle. */
export const describeCampusChanges = (changes = []) =>
	changes
		.map((change) => {
			const when = change.firstOfDay ? "" : ` à partir de ${time(change.at)}`;
			const from = change.previous ? ` (avant : ${change.previous})` : "";
			return `Campus ${change.campus}${when}${from}`;
		})
		.join(", puis ");

/** Changements au premier cours de la journée (affichés sur le jour). */
export const morningChanges = (changes = []) => changes.filter((change) => change.firstOfDay);
/** Changement en cours de journée qui commence avec ce cours (affiché sur le cours). */
export const changeAtEvent = (changes = [], event) => changes.find((change) => !change.firstOfDay && change.at === event.startDate);

/**
 * Étiquette « changement de campus ». N'apparaît que les jours où l'on change de campus.
 * `compact` : abréviation seule (bandeau des jours sur mobile).
 * `withTime` : heure du changement quand il a lieu en cours de journée.
 */
export default function CampusFlag({ changes, compact = false, withTime = true, className = "" }) {
	if (!changes?.length) return null;
	const label = describeCampusChanges(changes);
	if (compact) {
		return (
			<b className={`campus-flag is-compact ${className}`} title={label}>
				{campusShortLabel(changes[changes.length - 1].campus)}
			</b>
		);
	}
	return (
		<span className={`campus-flag ${className}`} title={label} role="note" aria-label={label}>
			<MapPin size={13} strokeWidth={2.4} aria-hidden="true" />
			<span className="campus-flag-name">
				{changes.map((change, index) => (
					<React.Fragment key={change.at}>
						{index > 0 && " → "}
						{change.campus}
						{withTime && !change.firstOfDay && <small> {time(change.at)}</small>}
					</React.Fragment>
				))}
			</span>
		</span>
	);
}
