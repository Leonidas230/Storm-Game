const Players = game.GetService("Players");
const TeleportService = game.GetService("TeleportService");
const Workspace = game.GetService("Workspace");

const PORTAL_NAME = "Hell Portal";
const DESTINATION_PLACE_ID = 71101928331601;

const boundPortals = new Set<BasePart>();
const teleportingPlayers = new Set<Player>();

function isSupportedCharacter(characterName: unknown): characterName is "Rage" | "Flood" | "Rain" {
	return characterName === "Rage" || characterName === "Flood" || characterName === "Rain";
}

function teleportPlayer(player: Player, selectedCharacter: unknown): void {
	const teleportOptions = new Instance("TeleportOptions");
	if (isSupportedCharacter(selectedCharacter)) {
		teleportOptions.SetTeleportData(selectedCharacter);
	} else if (selectedCharacter !== undefined) {
		warn(`Ignoring invalid SelectedCharacter for ${player.Name}: ${tostring(selectedCharacter)}`);
	}

	const [success, errorMessage] = pcall(() =>
		TeleportService.TeleportAsync(DESTINATION_PLACE_ID, [player], teleportOptions),
	);
	if (!success) {
		teleportingPlayers.delete(player);
		warn(`Failed to teleport ${player.Name} through Hell Portal: ${tostring(errorMessage)}`);
	}
}

function bindPortal(portal: BasePart): void {
	if (boundPortals.has(portal)) {
		return;
	}
	boundPortals.add(portal);

	portal.Touched.Connect((hitPart) => {
		const character = hitPart.FindFirstAncestorOfClass("Model");
		if (!character) {
			return;
		}

		const player = Players.GetPlayerFromCharacter(character);
		if (!player || teleportingPlayers.has(player)) {
			return;
		}

		teleportingPlayers.add(player);
		teleportPlayer(player, player.GetAttribute("SelectedCharacter"));
	});
}

function findPortal(instance: Instance): void {
	if (instance.Name === PORTAL_NAME && instance.IsA("BasePart")) {
		bindPortal(instance);
	}
}

for (const instance of Workspace.GetDescendants()) {
	findPortal(instance);
}

Workspace.DescendantAdded.Connect(findPortal);

TeleportService.TeleportInitFailed.Connect((player, _result, errorMessage, placeId) => {
	if (placeId !== DESTINATION_PLACE_ID) {
		return;
	}

	teleportingPlayers.delete(player);
	warn(`Teleport for ${player.Name} through Hell Portal failed: ${errorMessage}`);
});

Players.PlayerRemoving.Connect((player) => {
	teleportingPlayers.delete(player);
});
