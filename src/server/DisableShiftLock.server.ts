/**
 * Server script that disables Roblox Shift Lock (mouse lock) globally and for each joining player.
 */
const Players = game.GetService("Players");
const StarterPlayer = game.GetService("StarterPlayer");

StarterPlayer.EnableMouseLockOption = false;

function disableShiftLock(player: Player): void {
	player.DevEnableMouseLock = false;
}

Players.PlayerAdded.Connect(disableShiftLock);
Players.GetPlayers().forEach(disableShiftLock);
