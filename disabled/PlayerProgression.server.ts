// Temporarily disabled; kept here so the progression system can be restored later.
/**
 * Disabled server script managing player leaderstats (Level, XP, Horns, Kills), imp kill rewards, and DataStore persistence.
 */
const DataStoreService = game.GetService("DataStoreService");
const Players = game.GetService("Players");
const Workspace = game.GetService("Workspace");

const IMP_XP_REWARD = 10;
const IMP_HORNS_REWARD = 5;
const IMP_KILL_REWARD = 1;
const XP_PER_LEVEL = 100;
const PROGRESS_DATASTORE_NAME = "StormPlayerProgress_v1";

/** Live leaderstats references and DataStore synchronization state for a connected player. */
interface PlayerProgress {
	level: IntValue;
	xp: IntValue;
	xpToNextLevel: IntValue;
	horns: IntValue;
	kills: IntValue;
	isReady: boolean;
	canSave: boolean;
	isSaving: boolean;
	pendingKills: number;
}

/** Deserialized DataStore payload shape for a player's saved progression stats. */
interface SavedPlayerProgress {
	Level?: unknown;
	XP?: unknown;
	Horns?: unknown;
	Kills?: unknown;
}

const progressStore = DataStoreService.GetDataStore(PROGRESS_DATASTORE_NAME);
const playerProgress = new Map<Player, PlayerProgress>();
const trackedImps = new Set<Model>();
let activeSaves = 0;

function getXPRequired(level: number): number {
	return level * XP_PER_LEVEL;
}

function getOrCreateIntValue(parent: Instance, name: string, defaultValue: number): IntValue {
	const existing = parent.FindFirstChild(name);
	if (existing) {
		if (!existing.IsA("IntValue")) {
			error(`Cannot use ${name} under ${parent.GetFullName()}: expected an IntValue.`);
		}
		return existing;
	}

	const value = new Instance("IntValue");
	value.Name = name;
	value.Value = defaultValue;
	value.Parent = parent;
	return value;
}

function createPlayerProgress(player: Player): PlayerProgress {
	let leaderstats = player.FindFirstChild("leaderstats");
	if (!leaderstats) {
		leaderstats = new Instance("Folder");
		leaderstats.Name = "leaderstats";
		leaderstats.Parent = player;
	}
	if (!leaderstats.IsA("Folder")) {
		error(`Cannot create player stats for ${player.Name}: leaderstats is not a Folder.`);
	}

	const progress: PlayerProgress = {
		level: getOrCreateIntValue(leaderstats, "Level", 1),
		xp: getOrCreateIntValue(leaderstats, "XP", 0),
		xpToNextLevel: getOrCreateIntValue(leaderstats, "XPToNextLevel", XP_PER_LEVEL),
		horns: getOrCreateIntValue(leaderstats, "Horns", 0),
		kills: getOrCreateIntValue(leaderstats, "Kills", 0),
		isReady: false,
		canSave: false,
		isSaving: false,
		pendingKills: 0,
	};
	playerProgress.set(player, progress);
	return progress;
}

function updateXPRequirement(progress: PlayerProgress): void {
	progress.xpToNextLevel.Value = getXPRequired(progress.level.Value);
}

function addExperience(progress: PlayerProgress, amount: number): void {
	progress.xp.Value += amount;
	updateXPRequirement(progress);
	while (progress.xp.Value >= progress.xpToNextLevel.Value) {
		progress.xp.Value -= progress.xpToNextLevel.Value;
		progress.level.Value += 1;
		updateXPRequirement(progress);
	}
}

function applyImpKillReward(progress: PlayerProgress): void {
	progress.horns.Value += IMP_HORNS_REWARD;
	progress.kills.Value += IMP_KILL_REWARD;
	addExperience(progress, IMP_XP_REWARD);
}

function awardImpKill(player: Player): void {
	const progress = playerProgress.get(player);
	if (!progress) {
		return;
	}

	if (!progress.isReady) {
		progress.pendingKills += 1;
		return;
	}

	applyImpKillReward(progress);
}

function getSavedNumber(value: unknown, fallback: number): number {
	if (!typeIs(value, "number") || value !== value || value < 0 || value > 2_000_000_000) {
		return fallback;
	}
	return math.floor(value);
}

function restoreProgress(progress: PlayerProgress, savedData: unknown): void {
	let saved: SavedPlayerProgress = {};
	if (typeIs(savedData, "table")) {
		saved = savedData as SavedPlayerProgress;
	}

	progress.level.Value = math.max(1, getSavedNumber(saved.Level, 1));
	progress.xp.Value = getSavedNumber(saved.XP, 0);
	progress.horns.Value = getSavedNumber(saved.Horns, 0);
	progress.kills.Value = getSavedNumber(saved.Kills, 0);
	updateXPRequirement(progress);
	while (progress.xp.Value >= progress.xpToNextLevel.Value) {
		progress.xp.Value -= progress.xpToNextLevel.Value;
		progress.level.Value += 1;
		updateXPRequirement(progress);
	}
}

function flushPendingKills(progress: PlayerProgress): void {
	while (progress.pendingKills > 0) {
		progress.pendingKills -= 1;
		applyImpKillReward(progress);
	}
}

function loadPlayer(player: Player): void {
	const progress = createPlayerProgress(player);
	const key = `Player_${player.UserId}`;
	const [success, savedData] = pcall(() => progressStore.GetAsync(key));

	if (playerProgress.get(player) !== progress) {
		return;
	}

	if (!success) {
		warn(`Could not load progression for player ${player.UserId}: ${tostring(savedData)}`);
		// Avoid overwriting saved progress with defaults after a failed read.
		progress.isReady = true;
		flushPendingKills(progress);
		return;
	}

	restoreProgress(progress, savedData);
	progress.canSave = true;
	progress.isReady = true;
	flushPendingKills(progress);
}

function savePlayer(player: Player, progress: PlayerProgress): void {
	if (!progress.isReady || !progress.canSave || progress.isSaving) {
		return;
	}

	progress.isSaving = true;
	activeSaves += 1;
	const key = `Player_${player.UserId}`;
	const data: SavedPlayerProgress = {
		Level: progress.level.Value,
		XP: progress.xp.Value,
		Horns: progress.horns.Value,
		Kills: progress.kills.Value,
	};
	const [success, errorMessage] = pcall(() =>
		progressStore.UpdateAsync(key, () => $tuple(data)),
	);
	if (!success) {
		warn(`Could not save progression for player ${player.UserId}: ${tostring(errorMessage)}`);
	}
	progress.isSaving = false;
	activeSaves -= 1;
}

function setupImpRewards(model: Model): void {
	if (trackedImps.has(model)) {
		return;
	}

	trackedImps.add(model);
	const humanoid = model.FindFirstChildWhichIsA("Humanoid", true);
	if (!humanoid) {
		trackedImps.delete(model);
		return;
	}

	humanoid.Died.Connect(() => {
		const killerUserId = model.GetAttribute("LastDamagingUserId");
		if (model.GetAttribute("ImpRewardClaimed") === true || !typeIs(killerUserId, "number")) {
			return;
		}

		model.SetAttribute("ImpRewardClaimed", true);
		const killer = Players.GetPlayerByUserId(killerUserId);
		if (killer) {
			awardImpKill(killer);
		}
	});
}

function scanForImps(): void {
	Workspace.GetDescendants().forEach((descendant) => {
		if (descendant.IsA("Model") && descendant.Name.match("^IMP_").size() > 0) {
			setupImpRewards(descendant);
		}
	});
}

Players.PlayerAdded.Connect(loadPlayer);
Players.PlayerRemoving.Connect((player) => {
	const progress = playerProgress.get(player);
	if (progress) {
		savePlayer(player, progress);
		playerProgress.delete(player);
	}
});

Players.GetPlayers().forEach(loadPlayer);
scanForImps();
Workspace.DescendantAdded.Connect((descendant) => {
	if (descendant.IsA("Model") && descendant.Name.match("^IMP_").size() > 0) {
		task.defer(() => setupImpRewards(descendant));
	}
});

game.BindToClose(() => {
	playerProgress.forEach((progress, player) => savePlayer(player, progress));
	while (activeSaves > 0) {
		task.wait(0.1);
	}
});
