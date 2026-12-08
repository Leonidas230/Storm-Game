import { isPlayerInPvpArea } from "../shared/PvpArea";

const Players = game.GetService("Players");
const Workspace = game.GetService("Workspace");

const DIVE_HIT_RADIUS = 7;
const chargedTargets = new Map<Player, Set<Model>>();

function findImpModel(instance: Instance): Model | undefined {
	let candidate: Instance | undefined = instance;
	while (candidate && candidate !== Workspace) {
		if (candidate.IsA("Model") && candidate.Name.match("^IMP_").size() > 0) {
			return candidate;
		}
		candidate = candidate.Parent;
	}
}

function setImpKiller(imp: Model, player: Player): void {
	imp.SetAttribute("LastDamagingUserId", player.UserId);
}

task.spawn(() => {
	while (true) {
		task.wait(0.05);

		Players.GetPlayers().forEach((player) => {
			const character = player.Character;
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

			const root = character.FindFirstChild("HumanoidRootPart", true);
			if (!root?.IsA("BasePart")) {
				return;
			}

			Workspace.GetDescendants().forEach((descendant) => {
				if (!descendant.IsA("Model") || descendant === character || targets.has(descendant)) {
					return;
				}

				const targetRoot = descendant.FindFirstChild("HumanoidRootPart", true);
				const humanoid = descendant.FindFirstChildWhichIsA("Humanoid", true);
				if (
					!targetRoot?.IsA("BasePart") ||
					!humanoid ||
					humanoid.Health <= 0 ||
					targetRoot.Position.sub(root.Position).Magnitude > DIVE_HIT_RADIUS
				) {
					return;
				}

				const imp = findImpModel(descendant);
				if (imp === descendant) {
					targets.add(descendant);
					setImpKiller(descendant, player);
					humanoid.Health = 0;
					return;
				}

				const targetPlayer = Players.GetPlayerFromCharacter(descendant);
				if (
					targetPlayer &&
					targetPlayer !== player &&
					isPlayerInPvpArea(player) &&
					isPlayerInPvpArea(targetPlayer)
				) {
					targets.add(descendant);
					humanoid.Health = 0;
				}
			});
		});
	}
});
