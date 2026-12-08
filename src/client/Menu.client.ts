/**
 * Client UI script creating the character selection menu (Rage, Flood, Rain) and notifying the server via SelectCharacter.
 */
const Workspace = game.GetService("Workspace");
const player = game.GetService("Players").LocalPlayer;
const playerGui = player.WaitForChild("PlayerGui") as PlayerGui;
const selectionEvent = game.GetService("ReplicatedStorage").WaitForChild("SelectCharacter") as RemoteEvent;
const selectionArtwork = "rbxassetid://96572842020554";

const existingMenu = playerGui.FindFirstChild("StormMenu");
if (existingMenu) {
	existingMenu.Destroy();
}

const screenGui = new Instance("ScreenGui"); //ScreenGui to hold the character selection UI
screenGui.Name = "StormMenu";
screenGui.IgnoreGuiInset = true;
screenGui.ResetOnSpawn = false;
screenGui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling;
screenGui.Parent = playerGui;

const artwork = new Instance("ImageLabel"); //ImageLabel to display the character selection artwork
artwork.Name = "CharacterSelectionArtwork";
artwork.Size = UDim2.fromScale(1, 1);
artwork.BackgroundTransparency = 1;
artwork.BorderSizePixel = 0;
artwork.Image = selectionArtwork;
artwork.ScaleType = Enum.ScaleType.Stretch;
artwork.Parent = screenGui;

const characters = [
	{
		name: "Rage",
		image: "rbxassetid://120379642210490",
		selectedImage: "rbxassetid://114626131473611",
	},
	{
		name: "Flood",
		image: "rbxassetid://134889454671202",
		selectedImage: "rbxassetid://91159526420666",
	},
	{
		name: "Rain",
		image: "rbxassetid://100772244541171",
		selectedImage: "rbxassetid://116361057913991",
	},
];
const characterButtons: ImageButton[] = [];
const characterLabels: TextLabel[] = [];

const selectionTitle = new Instance("TextLabel");
selectionTitle.Name = "CharacterSelectionTitle";
selectionTitle.AnchorPoint = new Vector2(0.5, 0.5);
selectionTitle.Position = UDim2.fromScale(0.5, 0.32);
selectionTitle.Size = UDim2.fromScale(0.8, 0.08);
selectionTitle.BackgroundTransparency = 1;
selectionTitle.Font = Enum.Font.GrenzeGotisch;
selectionTitle.Text = "Choose your character";
selectionTitle.TextColor3 = Color3.fromRGB(255, 255, 255);
selectionTitle.TextScaled = true;
selectionTitle.Visible = true;
selectionTitle.ZIndex = 2;
selectionTitle.Parent = screenGui;

const openSelectionButton = new Instance("ImageButton"); //Button to open the character selection UI
openSelectionButton.Name = "OpenCharacterSelectionButton";
openSelectionButton.Position = UDim2.fromScale(0.09, 0.18);
openSelectionButton.Size = UDim2.fromOffset(154, 140);
openSelectionButton.BackgroundTransparency = 1;
openSelectionButton.BorderSizePixel = 0;
openSelectionButton.AutoButtonColor = true;
openSelectionButton.Image = "rbxassetid://117967665204425";
openSelectionButton.ScaleType = Enum.ScaleType.Fit;
openSelectionButton.Visible = false;
openSelectionButton.ZIndex = 3;
openSelectionButton.Parent = screenGui;

characters.forEach((character) => {
	const characterButton = new Instance("ImageButton");
	characterButton.Name = `${character.name}Button`;
	characterButton.AnchorPoint = new Vector2(0.5, 0.5);
	characterButton.BackgroundTransparency = 1;
	characterButton.BorderSizePixel = 0;
	characterButton.AutoButtonColor = true;
	characterButton.Image = character.image;
	characterButton.ScaleType = Enum.ScaleType.Fit;
	characterButton.ZIndex = 2;
	characterButton.Parent = screenGui;

	characterButtons.push(characterButton);
	const characterLabel = new Instance("TextLabel");
	characterLabel.Name = `${character.name}Label`;
	characterLabel.AnchorPoint = new Vector2(0.5, 0);
	characterLabel.BackgroundTransparency = 1;
	characterLabel.Font = Enum.Font.GrenzeGotisch;
	characterLabel.Text = character.name;
	characterLabel.TextColor3 = Color3.fromRGB(255, 255, 255);
	characterLabel.TextScaled = true;
	characterLabel.Visible = true;
	characterLabel.ZIndex = 2;
	characterLabel.Parent = screenGui;
	characterLabels.push(characterLabel);

	characterButton.Activated.Connect(() => {
		selectionEvent.FireServer(character.name);
		artwork.Image = character.selectedImage;
		characterButtons.forEach((button) => {
			button.Visible = false;
		});
		characterLabels.forEach((label) => {
			label.Visible = false;
		});
		selectionTitle.Visible = false;
		openSelectionButton.Visible = true;
		player.CameraMode = Enum.CameraMode.Classic;
		player.CameraMinZoomDistance = 12;
		player.CameraMaxZoomDistance = 12;
	});
});

function updateSelectedCharacter(): void {
	const selectedCharacter = player.GetAttribute("SelectedCharacter");
	if (!typeIs(selectedCharacter, "string")) {
		return;
	}

	const character = characters.find((candidate) => candidate.name === selectedCharacter);
	if (!character) {
		return;
	}

	artwork.Image = character.selectedImage;
	characterButtons.forEach((button) => {
		button.Visible = false;
	});
	characterLabels.forEach((label) => {
		label.Visible = false;
	});
	selectionTitle.Visible = false;
	openSelectionButton.Visible = true;
	player.CameraMode = Enum.CameraMode.Classic;
	player.CameraMinZoomDistance = 12;
	player.CameraMaxZoomDistance = 12;
}

player.GetAttributeChangedSignal("SelectedCharacter").Connect(updateSelectedCharacter);
updateSelectedCharacter();

function updateMenuLayout(): void {
	const viewportSize = Workspace.CurrentCamera?.ViewportSize;
	if (!viewportSize || viewportSize.X <= 1 || viewportSize.Y <= 1) {
		return;
	}

	const buttonSize = math.max(96, math.min(viewportSize.X / 6.5, viewportSize.Y / 3));
	characterButtons.forEach((characterButton, index) => {
		characterButton.Position = new UDim2(0.5, (index - 1) * buttonSize, 0.48, 0);
		characterButton.Size = UDim2.fromOffset(buttonSize, buttonSize);
		const characterLabel = characterLabels[index];
		characterLabel.Position = new UDim2(0.5, (index - 1) * buttonSize, 0.48, buttonSize / 2 + 8);
		characterLabel.Size = UDim2.fromOffset(buttonSize, math.max(24, buttonSize * 0.22));
	});

	const openButtonSize = math.max(64, math.min(viewportSize.X / 9.5, viewportSize.Y / 5.4));
	openSelectionButton.Position = UDim2.fromScale(0.09, 0.18);
	openSelectionButton.Size = UDim2.fromOffset(openButtonSize * 1.1, openButtonSize);
}

let viewportConnection: RBXScriptConnection | undefined;
function updateCameraConnection(): void {
	viewportConnection?.Disconnect();
	const camera = Workspace.CurrentCamera;
	if (camera) {
		viewportConnection = camera.GetPropertyChangedSignal("ViewportSize").Connect(updateMenuLayout);
	}
	updateMenuLayout();
}

Workspace.GetPropertyChangedSignal("CurrentCamera").Connect(updateCameraConnection);
updateCameraConnection();
// Connect the open selection button to show the character selection UI
openSelectionButton.Activated.Connect(() => {
	artwork.Image = selectionArtwork;
	characterButtons.forEach((button) => {
		button.Visible = true;
	});
	characterLabels.forEach((label) => {
		label.Visible = true;
	});
	selectionTitle.Visible = true;
	openSelectionButton.Visible = false;
});

