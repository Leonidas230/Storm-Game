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
const viewportSize = game.GetService("Workspace").CurrentCamera?.ViewportSize;
const buttonSize = viewportSize
	? math.clamp(math.min(viewportSize.X / 6.5, viewportSize.Y / 3), 175, 175)
	: 180;
const characterButtons: ImageButton[] = [];

const openSelectionButton = new Instance("ImageButton"); //Button to open the character selection UI
openSelectionButton.Name = "OpenCharacterSelectionButton";
openSelectionButton.Position = UDim2.fromOffset(130, 80);
openSelectionButton.Size = UDim2.fromOffset(120, 120);
openSelectionButton.BackgroundTransparency = 1;
openSelectionButton.BorderSizePixel = 0;
openSelectionButton.AutoButtonColor = true;
openSelectionButton.Image = "rbxassetid://117967665204425";
openSelectionButton.ScaleType = Enum.ScaleType.Fit;
openSelectionButton.Visible = false;
openSelectionButton.ZIndex = 3;
openSelectionButton.Parent = screenGui;

characters.forEach((character, index) => {
	const characterButton = new Instance("ImageButton");
	characterButton.Name = `${character.name}Button`;
	characterButton.AnchorPoint = new Vector2(0.5, 0.5);
	characterButton.Position = new UDim2(0.5, (index - 1) * (buttonSize), 0.47, 0);
	characterButton.Size = UDim2.fromOffset(buttonSize, buttonSize);
	characterButton.BackgroundTransparency = 1;
	characterButton.BorderSizePixel = 0;
	characterButton.AutoButtonColor = true;
	characterButton.Image = character.image;
	characterButton.ScaleType = Enum.ScaleType.Fit;
	characterButton.ZIndex = 2;
	characterButton.Parent = screenGui;

	characterButtons.push(characterButton);
	characterButton.Activated.Connect(() => {
		selectionEvent.FireServer(character.name);
		artwork.Image = character.selectedImage;
		characterButtons.forEach((button) => {
			button.Visible = false;
		});
		openSelectionButton.Visible = true;
		player.CameraMode = Enum.CameraMode.Classic;
		player.CameraMinZoomDistance = 12;
		player.CameraMaxZoomDistance = 12;
	});
});
// Connect the open selection button to show the character selection UI
openSelectionButton.Activated.Connect(() => {
	artwork.Image = selectionArtwork;
	characterButtons.forEach((button) => {
		button.Visible = true;
	});
	openSelectionButton.Visible = false;
});

