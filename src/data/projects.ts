// Project data configuration file
// Used to manage data for the project display page

import { byLang } from "../i18n/lang";

export interface Project {
	id: string;
	title: string;
	description: string;
	image: string;
	category: string;
	techStack: string[];
	status: "completed" | "in-progress" | "planned";
	liveDemo?: string;
	sourceCode?: string;
	visitUrl?: string;
	startDate: string;
	endDate?: string;
	featured?: boolean;
	tags?: string[];
	showImage?: boolean;
}

// 專案資料：新增專案就在陣列裡加一個 { ... } 區塊，欄位見上面的 Project
// 有介紹頁的專案：在 src/content/projects/<id>/index.md 寫內容，卡片會自動出現「專案介紹」按鈕
export const projectsData: Project[] = [
	{
		id: "salvebringer-ninja",
		title: byLang({
			zh_TW: "極癒忍傳 / SalvebringerNinja",
			en: "Salvebringer Ninjas",
		}),
		description: byLang({
			zh_TW:
				"日式和風輕無雙 ARPG，玩法風格類似《閃亂神樂》系列，有爽快的雜兵戰，也有些許強度的 Boss 戰。發行商：芒果派對。",
			en: "A Japanese-style, light musou ARPG in the vein of the SENRAN KAGURA series, with satisfying fights against crowds of enemies and some challenging boss battles. Published by Mango Party.",
		}),
		image: "assets/projects/salvebringer-ninja/cover.webp",
		category: byLang({ zh_TW: "遊戲", en: "Game" }),
		techStack: [
			"Unreal Engine 5",
			"C++",
			"ARPG",
			byLang({ zh_TW: "類無雙敵人AI", en: "Musou-style enemy AI" }),
			byLang({ zh_TW: "戰鬥體驗", en: "Combat feel" }),
		],
		status: "in-progress",
		visitUrl: "https://store.steampowered.com/app/3953390/_/",
		startDate: "2025-10-22",
		featured: true,
	},
	{
		id: "dreamstrikers",
		title: "DreamStrikers",
		description: byLang({
			zh_TW:
				"受《火影忍者 終極風暴》與《Jump Force》啟發的 3D 對戰格鬥遊戲，支援本機、街機、練習與 Steam 線上房間對戰。",
			en: "A 3D versus fighting game inspired by Naruto: Ultimate Ninja Storm and Jump Force, with local, arcade, practice and Steam online lobby matches.",
		}),
		image: "assets/projects/dreamstrikers/cover.webp",
		category: byLang({ zh_TW: "遊戲", en: "Game" }),
		techStack: [
			"Unreal Engine 5",
			"C++",
			"Blueprint",
			"StateTree",
			byLang({ zh_TW: "Steam 線上", en: "Steam Online" }),
		],
		status: "in-progress",
		visitUrl: "https://store.steampowered.com/app/3183230/_/",
		startDate: "2024-09-01",
		featured: true,
	},
];

// Get project statistics
export const getProjectStats = () => {
	const total = projectsData.length;
	const completed = projectsData.filter((p) => p.status === "completed").length;
	const inProgress = projectsData.filter(
		(p) => p.status === "in-progress",
	).length;
	const planned = projectsData.filter((p) => p.status === "planned").length;

	return {
		total,
		byStatus: {
			completed,
			inProgress,
			planned,
		},
	};
};

// Get projects by category
export const getProjectsByCategory = (category?: string) => {
	if (!category || category === "all") {
		return projectsData;
	}
	return projectsData.filter((p) => p.category === category);
};

// Get featured projects
export const getFeaturedProjects = () => {
	return projectsData.filter((p) => p.featured);
};

// Get all tech stacks
export const getAllTechStack = () => {
	const techSet = new Set<string>();
	projectsData.forEach((project) => {
		project.techStack.forEach((tech) => {
			techSet.add(tech);
		});
	});
	return Array.from(techSet).sort();
};
