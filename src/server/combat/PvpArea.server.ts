/**
 * Server script that periodically tracks whether each player is inside the PvP area and updates their PvpEnabled attribute.
 */
import { isPlayerInPvpArea } from "../../shared/pvp/PvpArea";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");

const UPDATE_INTERVAL = 0.1;
let elapsed = 0;
const trackedPlayers = new Set<Player>();

function updatePlayerPvpState(player: Player): void {
	const inPvpArea = isPlayerInPvpArea(player);
	if (player.GetAttribute("PvpEnabled") !== inPvpArea) {
		player.SetAttribute("PvpEnabled", inPvpArea);
	}
}

function bindPlayer(player: Player): void {
	trackedPlayers.add(player);
	player.SetAttribute("PvpEnabled", false);
	player.CharacterAdded.Connect(() => {
		task.defer(() => updatePlayerPvpState(player));
	});
	player.CharacterRemoving.Connect(() => {
		player.SetAttribute("PvpEnabled", false);
	});
	updatePlayerPvpState(player);
}

Players.GetPlayers().forEach(bindPlayer);
Players.PlayerAdded.Connect(bindPlayer);
Players.PlayerRemoving.Connect((player) => {
	trackedPlayers.delete(player);
});

RunService.Heartbeat.Connect((deltaTime) => {
	elapsed += deltaTime;
	if (elapsed < UPDATE_INTERVAL) {
		return;
	}
	elapsed = math.max(0, elapsed - UPDATE_INTERVAL);
	trackedPlayers.forEach(updatePlayerPvpState);
});
