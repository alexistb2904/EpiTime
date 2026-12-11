import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { MapPin } from "phosphor-react-native";
import { useTheme } from "../../context/ThemeContext";
import { CampusChange, campusShortLabel } from "../../utils/campus";

// Couleur « punaise » réservée aux changements de campus : distincte de l'accent, de l'orange des
// modifications et du rouge des annulations. Texte foncé sur les deux thèmes (contraste ≥ 7:1).
const CAMPUS_COLORS = {
	dark: { fill: "#6fe0d2", ink: "#0b2a26", soft: "rgba(111, 224, 210, 0.14)", line: "rgba(111, 224, 210, 0.45)" },
	light: { fill: "#3cc4b2", ink: "#0b2a26", soft: "rgba(60, 196, 178, 0.12)", line: "rgba(32, 150, 134, 0.4)" },
} as const;

export const useCampusColors = () => CAMPUS_COLORS[useTheme().theme.mode];

const time = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/** Changements au premier cours de la journée (affichés sur le jour). */
export const morningChanges = (changes: CampusChange[] = []) => changes.filter((change) => change.firstOfDay);
/** Changement en cours de journée qui commence avec ce cours (affiché sur le cours). */
export const changeAtEvent = (changes: CampusChange[] = [], startDate: string) => changes.find((change) => !change.firstOfDay && change.at === startDate);

/** Changement de campus qui commence avec ce cours, qu'il tombe le matin ou en cours de journée. */
export const findEventCampusChange = (changes: Map<string, CampusChange[]> | undefined, dayKey: (date: Date) => string, startDate: string) =>
	changes?.get(dayKey(new Date(startDate)))?.find((change) => change.at === startDate);

/** Phrase complète pour les lecteurs d'écran. */
export const describeCampusChanges = (changes: CampusChange[] = []) =>
	changes
		.map((change) => `campus ${change.campus}${change.firstOfDay ? "" : ` à partir de ${time(change.at)}`}${change.previous ? ` (avant : ${change.previous})` : ""}`)
		.join(", puis ");

/** Pastille « changement de campus ». `compact` : abréviation seule (bandeau des jours). */
export function CampusPill({ changes, compact = false }: { changes: CampusChange[]; compact?: boolean }) {
	const colors = useCampusColors();
	if (!changes.length) return null;
	if (compact) {
		return (
			<View style={[st.compact, { backgroundColor: colors.fill }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
				<Text style={[st.compactText, { color: colors.ink }]}>{campusShortLabel(changes[changes.length - 1].campus)}</Text>
			</View>
		);
	}
	return (
		<View style={[st.pill, { backgroundColor: colors.fill }]} accessible accessibilityLabel={`Changement de ${describeCampusChanges(changes)}`}>
			<MapPin color={colors.ink} size={13} weight="bold" />
			<Text style={[st.pillText, { color: colors.ink }]} numberOfLines={1}>
				{changes.map((change) => change.campus).join(" → ")}
			</Text>
		</View>
	);
}

/** Encart sous le titre du jour : où aller ce matin, et d'où l'on vient. */
export function CampusDayNotice({ changes }: { changes: CampusChange[] }) {
	const { theme } = useTheme();
	const colors = useCampusColors();
	if (!changes.length) return null;
	const change = changes[0];
	return (
		<View
			style={[st.notice, { backgroundColor: colors.soft, borderColor: colors.line }]}
			accessible
			accessibilityRole="text"
			accessibilityLabel={`Changement de ${describeCampusChanges(changes)}`}>
			<View style={[st.noticeIcon, { backgroundColor: colors.fill }]}>
				<MapPin color={colors.ink} size={18} weight="bold" />
			</View>
			<View style={st.noticeBody}>
				<Text style={[st.noticeTitle, { color: theme.text }]} numberOfLines={1}>
					Campus {change.campus}
				</Text>
				<Text style={[st.noticeText, { color: theme.muted }]} numberOfLines={2}>
					{change.previous ? `Changement : tu étais à ${change.previous}.` : "Lieu de tes prochains cours."}
				</Text>
			</View>
		</View>
	);
}

/** Bandeau plein dans la carte « prochain cours » de l'accueil : la première chose à lire. */
export function CampusBanner({ change }: { change: CampusChange }) {
	const colors = useCampusColors();
	return (
		<View style={[st.banner, { backgroundColor: colors.fill }]} accessible accessibilityLabel={`Changement de ${describeCampusChanges([change])}`}>
			<MapPin color={colors.ink} size={18} weight="bold" />
			<Text style={[st.bannerText, { color: colors.ink }]} numberOfLines={2}>
				<Text style={st.bannerStrong}>Campus {change.campus}</Text>
				{change.previous ? ` · tu étais à ${change.previous}` : ""}
			</Text>
		</View>
	);
}

const st = StyleSheet.create({
	banner: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 14, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 14 },
	bannerText: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: "600" },
	bannerStrong: { fontSize: 15, fontWeight: "900" },
	pill: { flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 4, minHeight: 24, paddingLeft: 7, paddingRight: 9, borderRadius: 12 },
	pillText: { flexShrink: 1, fontSize: 12, fontWeight: "800" },
	compact: { paddingHorizontal: 5, paddingVertical: 1, borderRadius: 6 },
	compactText: { fontSize: 10, lineHeight: 13, fontWeight: "900", letterSpacing: 0.4 },
	notice: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: -2, marginBottom: 14, padding: 12, borderRadius: 16, borderWidth: 1 },
	noticeIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
	noticeBody: { flex: 1, minWidth: 0 },
	noticeTitle: { fontSize: 16, fontWeight: "900" },
	noticeText: { marginTop: 2, fontSize: 13, lineHeight: 18, fontWeight: "600" },
});
