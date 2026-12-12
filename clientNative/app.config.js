const fs = require("node:fs");
const path = require("node:path");

function parseDotEnv(raw) {
	const parsed = {};
	for (const line of raw.split(/\r?\n/)) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith("#")) continue;
		const eqIndex = trimmed.indexOf("=");
		if (eqIndex <= 0) continue;

		const key = trimmed.slice(0, eqIndex).trim();
		let value = trimmed.slice(eqIndex + 1).trim();

		if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
			value = value.slice(1, -1);
		}

		parsed[key] = value;
	}
	return parsed;
}

function loadRootEnv() {
	const rootEnvPath = path.resolve(__dirname, "../.env");
	if (!fs.existsSync(rootEnvPath)) return {};
	return parseDotEnv(fs.readFileSync(rootEnvPath, "utf8"));
}

module.exports = ({ config }) => {
	const rootEnv = loadRootEnv();
	const extra = config.extra || {};

	const read = (key, fallback) => {
		const value = process.env[key] || rootEnv[key] || fallback;
		return typeof value === "string" && value.trim() ? value.trim() : undefined;
	};

	const expoProjectId = read("EXPO_PUBLIC_EXPO_PROJECT_ID", extra.eas?.projectId);
	const googleServicesFile = read("GOOGLE_SERVICES_JSON", config.android?.googleServicesFile);
	const apiBase = read("EXPO_PUBLIC_API_BASE", extra.apiBase);
	const rybbitAnalyticsHost = read("EXPO_PUBLIC_RYBBIT_API_BASE", read("RYBBIT_API_BASE", extra.rybbitAnalyticsHost));
	const rybbitSiteId = read("EXPO_PUBLIC_RYBBIT_SITE_ID", read("RYBBIT_PHONE_SITE_ID", extra.rybbitSiteId));
	const isReleaseBuild = process.env.NODE_ENV === "production" || ["preview", "production"].includes(process.env.EAS_BUILD_PROFILE);
	if (isReleaseBuild && apiBase && !/^https:\/\//i.test(apiBase)) {
		throw new Error("EXPO_PUBLIC_API_BASE must use HTTPS for preview and production Android builds.");
	}
	const blockedAndroidPermissions = [...new Set([...(config.android?.blockedPermissions || []), "android.permission.SYSTEM_ALERT_WINDOW"])];
	const androidWidgetConfig = {
		widgets: [
			{
				name: "NextCourse",
				label: "Prochain cours",
				description: "Affiche le prochain cours EpiTime.",
				minWidth: "180dp",
				minHeight: "110dp",
				targetCellWidth: 3,
				targetCellHeight: 2,
				resizeMode: "horizontal|vertical",
				previewImage: "./assets/widget-preview/nextcourse.png",
				updatePeriodMillis: 1800000,
			},
			{
				name: "TodayCourses",
				label: "Ma journée",
				description: "Affiche l'heure qui compte maintenant : fin du cours, fin de la pause ou prochain cours, avec la salle.",
				minWidth: "110dp",
				minHeight: "110dp",
				targetCellWidth: 2,
				targetCellHeight: 2,
				resizeMode: "horizontal|vertical",
				previewImage: "./assets/widget-preview/todaycourses.png",
				updatePeriodMillis: 1800000,
			},
			{
				name: "UpcomingCourses",
				label: "Prochains cours",
				description: "Affiche les prochains cours EpiTime.",
				minWidth: "180dp",
				minHeight: "110dp",
				targetCellWidth: 3,
				targetCellHeight: 2,
				resizeMode: "horizontal|vertical",
				previewImage: "./assets/widget-preview/upcomingcourses.png",
				updatePeriodMillis: 1800000,
			},
			{
				name: "SemesterGrades",
				label: "Moyenne et notes",
				description: "Affiche la moyenne du semestre et les dernières notes EpiTime.",
				minWidth: "230dp",
				minHeight: "180dp",
				targetCellWidth: 4,
				targetCellHeight: 3,
				resizeMode: "horizontal|vertical",
				previewImage: "./assets/widget-preview/semestergrades.png",
				updatePeriodMillis: 1800000,
			},
			{
				name: "SemesterOverview",
				label: "Vue du semestre",
				description: "Affiche la moyenne du semestre et les prochains cours EpiTime.",
				minWidth: "230dp",
				minHeight: "180dp",
				targetCellWidth: 4,
				targetCellHeight: 3,
				resizeMode: "horizontal|vertical",
				previewImage: "./assets/widget-preview/semesteroverview.png",
				updatePeriodMillis: 1800000,
			},
		],
	};
	const basePlugins = config.plugins || [];

	return {
		...config,
		android: {
			...config.android,
			googleServicesFile,
			blockedPermissions: blockedAndroidPermissions,
		},
		plugins: [
			...basePlugins,
			[
				"expo-image-picker",
				{
					photosPermission: "EpiTime utilise vos photos pour les joindre à vos notes de cours.",
					cameraPermission: "EpiTime utilise l'appareil photo pour ajouter des photos à vos notes de cours.",
					microphonePermission: false,
				},
			],
			"expo-asset",
			"expo-status-bar",
			"expo-web-browser",
			"expo-document-picker",
			"expo-file-system",
			"expo-background-task",
			["react-native-android-widget", androidWidgetConfig],
		],
		extra: {
			...extra,
			apiBase,
			rybbitAnalyticsHost,
			rybbitSiteId,
			microsoftClientId: read("EXPO_PUBLIC_MICROSOFT_CLIENT_ID", extra.microsoftClientId),
			microsoftTenant: read("EXPO_PUBLIC_MICROSOFT_TENANT", extra.microsoftTenant),
			microsoftRedirectUri: read("EXPO_PUBLIC_MICROSOFT_REDIRECT_URI", extra.microsoftRedirectUri),
			microsoftWebRedirectUri: read("EXPO_PUBLIC_MICROSOFT_WEB_REDIRECT_URI", extra.microsoftWebRedirectUri),
			expoProjectId,
			eas: {
				...extra.eas,
				projectId: expoProjectId || extra.eas?.projectId,
			},
		},
	};
};
