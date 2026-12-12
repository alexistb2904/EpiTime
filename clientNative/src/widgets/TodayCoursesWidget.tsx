"use no memo";

import { FlexWidget, TextWidget } from "react-native-android-widget";
import { courseUri, dayLabel, dayMoment, formatTime, type DayMomentKind } from "./courseWidgetFormat";
import { CampusChip, CourseDot, CourseList, EmptyNote, PlaceIcon, WidgetShell, type CourseWidgetProps } from "./widgetParts";

// L'heure affichée est toujours une heure fixe (jamais « dans 12 min ») : le widget n'est redessiné
// qu'aux débuts et fins de cours, une durée serait fausse entre deux.
const LABELS: Record<Exclude<DayMomentKind, "later">, string> = { course: "Fin du cours", break: "Fin de la pause", first: "Premier cours" };

export function TodayCoursesWidget({ payload, theme, width, height }: CourseWidgetProps) {
	const now = Date.now();
	const moment = dayMoment(payload, now);
	const tall = height >= 220;
	const wide = !tall && width >= 250;
	const small = !tall && !wide && (width < 130 || height < 130);
	const padding = small || tall || wide ? 12 : 14;

	if (!moment) {
		return (
			<WidgetShell theme={theme} uri={courseUri()} label="Aucun cours prévu" padding={padding}>
				<EmptyNote theme={theme} title="Aucun cours prévu" hint={small ? undefined : "Ouvre EpiTime pour synchroniser ton planning"} />
			</WidgetShell>
		);
	}

	const { kind, focus, then, upcoming } = moment;
	const rest = upcoming.filter((course) => course !== focus);
	const list = (tall || wide) && rest.length > 0;
	const label = kind === "later" ? dayLabel(focus.startMillis, now) : small && kind === "break" ? "Fin de pause" : LABELS[kind];
	const time = formatTime(moment.time);
	// Le cours où il faut se rendre : le suivant pendant un cours, sinon celui qui arrive.
	const target = kind === "course" ? then : focus;
	// Sous le titre : ce qui suit (pendant un cours) et la salle où aller.
	const note = kind !== "course" ? "" : then ? `Ensuite ${formatTime(then.startMillis)}` : "Dernier cours";
	const place = target?.room || "";
	const campus = target?.campusChange && target.campus ? target.campus : undefined;
	// Avec la liste à côté, « Ensuite » ferait doublon avec sa première ligne.
	const showNext = !(list && kind === "course" && then);
	const line = { color: theme.textMuted, fontSize: small ? 12 : 13, fontWeight: "500" } as const;
	// Au format minimum une seule ligne tient sous l'heure : la suite pendant un cours, sinon la salle.
	const showNote = showNext && Boolean(note);
	const showPlace = showNext && Boolean(place) && !(small && note);

	const summary = (
		<FlexWidget style={{ flex: 1, width: "match_parent" }}>
			<TextWidget text={label} maxLines={1} truncate="END" style={{ color: theme.primary, fontSize: small ? 12 : 13, fontWeight: "700" }} />
			<TextWidget text={time} maxLines={1} style={{ color: theme.text, fontSize: small ? 30 : tall ? 40 : 38, fontWeight: "700", letterSpacing: -0.02 }} />
			{small ? null : (
				<FlexWidget style={{ width: "match_parent", flexDirection: "row", alignItems: "flex-start" }}>
					<FlexWidget style={{ marginTop: 6, marginRight: 6 }}>
						<CourseDot color={focus.color} />
					</FlexWidget>
					<FlexWidget style={{ flex: 1 }}>
						<TextWidget text={focus.title} maxLines={!list && height >= (note && place ? 185 : 165) ? 2 : 1} truncate="END" style={{ color: theme.text, fontSize: 14, fontWeight: "700" }} />
					</FlexWidget>
				</FlexWidget>
			)}
			<FlexWidget style={{ flex: 1 }} />
			{showNote ? <TextWidget text={note} maxLines={1} truncate="END" style={line} /> : null}
			{showPlace ? (
				<FlexWidget style={{ width: "match_parent", flexDirection: "row", alignItems: "center" }}>
					{campus ? <CampusChip theme={theme} campus={campus} short /> : <PlaceIcon color={theme.primary} size={14} />}
					<FlexWidget style={{ flex: 1, marginLeft: 4 }}>
						<TextWidget text={place} maxLines={1} truncate="END" style={line} />
					</FlexWidget>
				</FlexWidget>
			) : null}
		</FlexWidget>
	);

	const a11y = `${label} ${time}. ${focus.title}.${note ? ` ${note}.` : ""}${place ? ` Salle ${place}.` : ""}${campus ? ` Changement de campus : ${campus}.` : ""}`;
	return (
		<WidgetShell theme={theme} uri={courseUri(focus)} label={a11y} padding={padding}>
			{!list ? (
				summary
			) : tall ? (
				<FlexWidget style={{ flex: 1, width: "match_parent" }}>
					<FlexWidget style={{ width: "match_parent", height: 112, padding: 2 }}>{summary}</FlexWidget>
					<FlexWidget style={{ flex: 1, width: "match_parent", marginTop: 10 }}>
						<CourseList courses={rest} theme={theme} />
					</FlexWidget>
				</FlexWidget>
			) : (
				<FlexWidget style={{ flex: 1, width: "match_parent", flexDirection: "row" }}>
					<FlexWidget style={{ width: Math.max(118, Math.round(width * 0.38)), height: "match_parent", padding: 2 }}>{summary}</FlexWidget>
					<FlexWidget style={{ flex: 1, height: "match_parent", marginLeft: 10 }}>
						<CourseList courses={rest} theme={theme} />
					</FlexWidget>
				</FlexWidget>
			)}
		</WidgetShell>
	);
}
