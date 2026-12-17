/**
 * Client UI script rendering the top HUD badge showing whether the local player is in the PvP zone or a safe zone.
 */
const Players = game.GetService("Players");

const player = Players.LocalPlayer;
const playerGui = player.WaitForChild("PlayerGui") as PlayerGui;

const existingGui = playerGui.FindFirstChild("PvpStatusGui");
existingGui?.Destroy();

const screenGui = new Instance("ScreenGui");
screenGui.Name = "PvpStatusGui";
screenGui.ResetOnSpawn = false;
screenGui.DisplayOrder = 15;
screenGui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling;
screenGui.Parent = playerGui;

const badge = new Instance("Frame");
badge.Name = "StatusBadge";
badge.AnchorPoint = new Vector2(0.5, 0);
badge.Position = new UDim2(0.5, 0, 0, 10);
badge.Size = UDim2.fromOffset(196, 32);
badge.BorderSizePixel = 0;
badge.Visible = false;
badge.Parent = screenGui;

const corner = new Instance("UICorner");
corner.CornerRadius = new UDim(1, 0);
corner.Parent = badge;

const stroke = new Instance("UIStroke");
stroke.Thickness = 1.5;
stroke.Parent = badge;

const label = new Instance("TextLabel");
label.Name = "StatusLabel";
label.Size = UDim2.fromScale(1, 1);
label.BackgroundTransparency = 1;
label.Font = Enum.Font.GothamBold;
label.TextSize = 13;
label.TextColor3 = Color3.fromRGB(255, 255, 255);
label.Parent = badge;

function updateStatusDisplay(): void {
	const selectedCharacter = player.GetAttribute("SelectedCharacter");
	const isPlayableCharacter =
		selectedCharacter === "Rage" || selectedCharacter === "Flood" || selectedCharacter === "Rain";
	if (!isPlayableCharacter) {
		badge.Visible = false;
		return;
	}

	badge.Visible = true;
	const pvpEnabled = player.GetAttribute("PvpEnabled") === true;
	if (pvpEnabled) {
		badge.BackgroundColor3 = Color3.fromRGB(130, 28, 36);
		badge.BackgroundTransparency = 0.15;
		stroke.Color = Color3.fromRGB(255, 95, 105);
		label.Text = "PVP ENABLED";
	} else {
		badge.BackgroundColor3 = Color3.fromRGB(20, 32, 48);
		badge.BackgroundTransparency = 0.2;
		stroke.Color = Color3.fromRGB(116, 188, 255);
		label.Text = "SAFE ZONE • PVP OFF";
	}
}

player.GetAttributeChangedSignal("PvpEnabled").Connect(updateStatusDisplay);
player.GetAttributeChangedSignal("SelectedCharacter").Connect(updateStatusDisplay);
updateStatusDisplay();
