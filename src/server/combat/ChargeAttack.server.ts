import { isPlayerInPvpArea } from "../../shared/pvp/PvpArea";

const Players = game.GetService("Players");
const Workspace = game.GetService("Workspace");
const RunService = game.GetService("RunService");

const DIVE_HIT_RADIUS = 7;
const UPDATE_INTERVAL = 0.1;
const chargedTargets = new Map<Player, Set<Model>>();
const trackedImps = new Set<Model>();
const playerCharacters = new Map<Player, { character: Model; root: BasePart; humanoid: Humanoid }>();

function isImpModel(instance: Instance): instance is Model {
	return instance.IsA("Model") && instance.Name.match("^IMP_").size() > 0;
}

function trackImp(instance: Instance): void {
	if (isImpModel(instance)) {
		trackedImps.add(instance);
	}
}

function setImpKiller(imp: Model, player: Player): void {
	imp.SetAttribute("LastDamagingUserId", player.UserId);
}

function cachePlayerCharacter(player: Player, character: Model | undefined): void {
	playerCharacters.delete(player);
	if (!character) {
		return;
	}
	const root = character.FindFirstChild("HumanoidRootPart", true);
	const humanoid = character.FindFirstChildWhichIsA("Humanoid", true);
	if (root?.IsA("BasePart") && humanoid) {
		playerCharacters.set(player, { character, root, humanoid });
	}
}

Players.GetPlayers().forEach((player) => {
	cachePlayerCharacter(player, player.Character);
	player.CharacterAdded.Connect((character) => cachePlayerCharacter(player, character));
	player.CharacterRemoving.Connect(() => cachePlayerCharacter(player, undefined));
});
Players.PlayerAdded.Connect((player) => {
	cachePlayerCharacter(player, player.Character);
	player.CharacterAdded.Connect((character) => cachePlayerCharacter(player, character));
	player.CharacterRemoving.Connect(() => cachePlayerCharacter(player, undefined));
});

Workspace.GetDescendants().forEach(trackImp);
Workspace.DescendantAdded.Connect(trackImp);
Workspace.DescendantRemoving.Connect((descendant) => {
	if (descendant.IsA("Model")) {
		trackedImps.delete(descendant);
	}
});
Players.PlayerRemoving.Connect((player) => {
	chargedTargets.delete(player);
	playerCharacters.delete(player);
});

let elapsed = 0;
RunService.Heartbeat.Connect((deltaTime) => {
	elapsed += deltaTime;
	if (elapsed < UPDATE_INTERVAL) {
		return;
	}
	elapsed = math.max(0, elapsed - UPDATE_INTERVAL);

	const players = Players.GetPlayers();
	players.forEach((player) => {
		const cachedCharacter = playerCharacters.get(player);
		const character = cachedCharacter?.character;
		if (!character) {
			chargedTargets.delete(player);
			return;
		}

			const isDiving = character.GetAttribute("FlyDiveActive") === true;
			if (!isDiving) {
				chargedTargets.delete(player);
				return;
			}

			let targets = chargedTargets.get(player);
			if (!targets) {
				targets = new Set<Model>();
				chargedTargets.set(player, targets);
			}

			const root = cachedCharacter!.root;
			const attackerHumanoid = cachedCharacter!.humanoid;
			if (attackerHumanoid.Health <= 0) {
				return;
			}

			let attackerInPvp: boolean | undefined;
			const checkTarget = (
				target: Model,
				isImp: boolean,
				cachedRoot?: BasePart,
				cachedHumanoid?: Humanoid,
			): void => {
				if (target === character || targets.has(target)) {
					return;
				}

				const targetRoot = cachedRoot ?? target.FindFirstChild("HumanoidRootPart", true);
				const humanoid = cachedHumanoid ?? target.FindFirstChildWhichIsA("Humanoid", true);
				if (
					!targetRoot?.IsA("BasePart") ||
					!humanoid ||
					humanoid.Health <= 0 ||
					targetRoot.Position.sub(root.Position).Magnitude > DIVE_HIT_RADIUS
				) {
					return;
				}

				if (isImp) {
					targets.add(target);
					setImpKiller(target, player);
					humanoid.Health = 0;
					return;
				}

				const targetPlayer = Players.GetPlayerFromCharacter(target);
				if (!targetPlayer || targetPlayer === player) {
					return;
				}

				if (attackerInPvp === undefined) {
					attackerInPvp = isPlayerInPvpArea(player);
				}
				if (attackerInPvp && isPlayerInPvpArea(targetPlayer)) {
					targets.add(target);
					humanoid.Health = 0;
				}
			};

			players.forEach((targetPlayer) => {
				const cachedTarget = playerCharacters.get(targetPlayer);
				if (cachedTarget) {
					checkTarget(cachedTarget.character, false, cachedTarget.root, cachedTarget.humanoid);
				}
			});
			trackedImps.forEach((imp) => {
				if (imp.Parent && isImpModel(imp)) {
					checkTarget(imp, true);
				} else {
					trackedImps.delete(imp);
				}
			});
	});
});
