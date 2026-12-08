/**
 * Server script that periodically tracks whether each player is inside the PvP area and updates their PvpEnabled attribute.
 */
import { isPlayerInPvpArea } from "../shared/PvpArea";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");

const UPDATE_INTERVAL = 0.1;
let elapsed = 0;

function updatePlayerPvpState(player: Player): void {
	const inPvpArea = isPlayerInPvpArea(player);
	if (player.GetAttribute("PvpEnabled") !== inPvpArea) {
		player.SetAttribute("PvpEnabled", inPvpArea);
	}
}

function bindPlayer(player: Player): void {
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

RunService.Heartbeat.Connect((deltaTime) => {
	elapsed += deltaTime;
	if (elapsed < UPDATE_INTERVAL) {
		return;
	}
	elapsed = 0;
	Players.GetPlayers().forEach(updatePlayerPvpState);
});
