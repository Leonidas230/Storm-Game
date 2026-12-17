/**
 * Client UI script implementing the radial emoji wheel (toggled with G) that fires ShowEmoji to display reactions.
 */
import { EMOJIS } from "../../shared/emojis/Emojis";

const ContentProvider = game.GetService("ContentProvider");
const Players = game.GetService("Players");
const ReplicatedStorage = game.GetService("ReplicatedStorage");
const UserInputService = game.GetService("UserInputService");
const Workspace = game.GetService("Workspace");

const player = Players.LocalPlayer;
const playerGui = player.WaitForChild("PlayerGui") as PlayerGui;
const showEmojiRemote = ReplicatedStorage.WaitForChild("ShowEmoji") as RemoteEvent;

const existingGui = playerGui.FindFirstChild("EmojiWheelGui");
existingGui?.Destroy();

const screenGui = new Instance("ScreenGui");
screenGui.Name = "EmojiWheelGui";
screenGui.IgnoreGuiInset = true;
screenGui.ResetOnSpawn = false;
screenGui.DisplayOrder = 50;
screenGui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling;
screenGui.Parent = playerGui;

const backdrop = new Instance("Frame");
backdrop.Name = "Backdrop";
backdrop.Size = UDim2.fromScale(1, 1);
backdrop.BackgroundColor3 = Color3.fromRGB(9, 12, 20);
backdrop.BackgroundTransparency = 0.3;
backdrop.BorderSizePixel = 0;
backdrop.Visible = false;
backdrop.Parent = screenGui;

const wheel = new Instance("Frame");
wheel.Name = "Wheel";
wheel.AnchorPoint = new Vector2(0.5, 0.5);
wheel.Position = UDim2.fromScale(0.5, 0.5);
wheel.Size = UDim2.fromOffset(600, 600);
wheel.BackgroundTransparency = 1;
wheel.Parent = backdrop;

const wheelScale = new Instance("UIScale");
wheelScale.Scale = 1;
wheelScale.Parent = wheel;

const center = new Instance("Frame");
center.Name = "Center";
center.AnchorPoint = new Vector2(0.5, 0.5);
center.Position = UDim2.fromScale(0.5, 0.5);
center.Size = UDim2.fromOffset(190, 190);
center.BackgroundColor3 = Color3.fromRGB(18, 24, 37);
center.BorderSizePixel = 0;
center.ZIndex = 2;
center.Parent = wheel;

const centerCorner = new Instance("UICorner");
centerCorner.CornerRadius = new UDim(1, 0);
centerCorner.Parent = center;

const centerStroke = new Instance("UIStroke");
centerStroke.Color = Color3.fromRGB(116, 188, 255);
centerStroke.Thickness = 2;
centerStroke.Transparency = 0.1;
centerStroke.Parent = center;

const title = new Instance("TextLabel");
title.Name = "Title";
title.Position = UDim2.fromOffset(12, 26);
title.Size = new UDim2(1, -24, 0, 28);
title.BackgroundTransparency = 1;
title.Font = Enum.Font.GothamBold;
title.Text = "EMOJIS";
title.TextColor3 = Color3.fromRGB(130, 198, 255);
title.TextSize = 20;
title.ZIndex = 3;
title.Parent = center;

const selectedEmojiLabel = new Instance("TextLabel");
selectedEmojiLabel.Name = "SelectedEmojiLabel";
selectedEmojiLabel.Position = UDim2.fromOffset(12, 72);
selectedEmojiLabel.Size = new UDim2(1, -24, 0, 44);
selectedEmojiLabel.BackgroundTransparency = 1;
selectedEmojiLabel.Font = Enum.Font.GothamBold;
selectedEmojiLabel.Text = "Choose an emoji";
selectedEmojiLabel.TextColor3 = Color3.fromRGB(245, 248, 255);
selectedEmojiLabel.TextSize = 16;
selectedEmojiLabel.TextWrapped = true;
selectedEmojiLabel.ZIndex = 3;
selectedEmojiLabel.Parent = center;

const selectedEmojiPreview = new Instance("ImageLabel");
selectedEmojiPreview.Name = "SelectedEmojiPreview";
selectedEmojiPreview.AnchorPoint = new Vector2(0.5, 0.5);
selectedEmojiPreview.Position = new UDim2(0.5, 0, 0.5, 0);
selectedEmojiPreview.Size = UDim2.fromOffset(66, 66);
selectedEmojiPreview.BackgroundTransparency = 1;
selectedEmojiPreview.BorderSizePixel = 0;
selectedEmojiPreview.ScaleType = Enum.ScaleType.Fit;
selectedEmojiPreview.Visible = false;
selectedEmojiPreview.ZIndex = 3;
selectedEmojiPreview.Parent = center;

const hint = new Instance("TextLabel");
hint.Name = "Hint";
hint.Position = UDim2.fromOffset(12, 134);
hint.Size = new UDim2(1, -24, 0, 24);
hint.BackgroundTransparency = 1;
hint.Font = Enum.Font.Gotham;
hint.Text = "G or ESC to close";
hint.TextColor3 = Color3.fromRGB(170, 182, 203);
hint.TextSize = 12;
hint.ZIndex = 3;
hint.Parent = center;

function updateWheelScale(): void {
	const viewportSize = Workspace.CurrentCamera?.ViewportSize;
	if (viewportSize) {
		wheelScale.Scale = math.clamp(math.min(viewportSize.X, viewportSize.Y) / 650, 0.55, 1);
	}
}

let viewportConnection: RBXScriptConnection | undefined;
function updateCameraConnection(): void {
	viewportConnection?.Disconnect();
	const camera = Workspace.CurrentCamera;
	if (camera) {
		viewportConnection = camera.GetPropertyChangedSignal("ViewportSize").Connect(updateWheelScale);
	}
	updateWheelScale();
}

Workspace.GetPropertyChangedSignal("CurrentCamera").Connect(updateCameraConnection);
updateCameraConnection();

function resetCenterPreview(): void {
	selectedEmojiPreview.Visible = false;
	selectedEmojiPreview.Image = "";
	selectedEmojiLabel.Visible = true;
	selectedEmojiLabel.Text = "Choose an emoji";
}

const radius = 207;
const emojiButtons: ImageButton[] = [];
EMOJIS.forEach((emojiDef, index) => {
	const angle = math.rad(-90 + index * 45);
	const button = new Instance("ImageButton");
	button.Name = `${emojiDef.name}Button`;
	button.AnchorPoint = new Vector2(0.5, 0.5);
	button.Position = new UDim2(0.5, math.cos(angle) * radius, 0.5, math.sin(angle) * radius);
	button.Size = UDim2.fromOffset(108, 108);
	button.BackgroundColor3 = Color3.fromRGB(31, 43, 62);
	button.BorderSizePixel = 0;
	button.AutoButtonColor = true;
	button.Image = emojiDef.image;
	button.ScaleType = Enum.ScaleType.Fit;
	button.ZIndex = 2;
	button.Parent = wheel;

	const padding = new Instance("UIPadding");
	padding.PaddingTop = new UDim(0, 12);
	padding.PaddingBottom = new UDim(0, 12);
	padding.PaddingLeft = new UDim(0, 12);
	padding.PaddingRight = new UDim(0, 12);
	padding.Parent = button;

	const corner = new Instance("UICorner");
	corner.CornerRadius = new UDim(1, 0);
	corner.Parent = button;

	const stroke = new Instance("UIStroke");
	stroke.Color = Color3.fromRGB(98, 133, 178);
	stroke.Thickness = 1;
	stroke.Parent = button;

	button.MouseEnter.Connect(() => {
		selectedEmojiLabel.Visible = false;
		selectedEmojiPreview.Image = emojiDef.image;
		selectedEmojiPreview.Visible = true;
	});
	button.MouseLeave.Connect(() => {
		if (selectedEmojiPreview.Image === emojiDef.image) {
			resetCenterPreview();
		}
	});
	button.Activated.Connect(() => {
		showEmojiRemote.FireServer(emojiDef.name);
		closeWheel();
	});
	emojiButtons.push(button);
});

task.spawn(() => {
	pcall(() => ContentProvider.PreloadAsync(emojiButtons));
});

let previousMouseBehavior = UserInputService.MouseBehavior;
let previousMouseIconEnabled = UserInputService.MouseIconEnabled;

function openWheel(): void {
	player.SetAttribute("ActiveWheel", "Emoji");
	previousMouseBehavior = UserInputService.MouseBehavior;
	previousMouseIconEnabled = UserInputService.MouseIconEnabled;
	UserInputService.MouseBehavior = Enum.MouseBehavior.Default;
	UserInputService.MouseIconEnabled = true;
	resetCenterPreview();
	backdrop.Visible = true;
}

function closeWheel(): void {
	if (!backdrop.Visible) {
		return;
	}
	backdrop.Visible = false;
	UserInputService.MouseBehavior = previousMouseBehavior;
	UserInputService.MouseIconEnabled = previousMouseIconEnabled;
	if (player.GetAttribute("ActiveWheel") === "Emoji") {
		player.SetAttribute("ActiveWheel", undefined);
	}
}

player.GetAttributeChangedSignal("ActiveWheel").Connect(() => {
	if (backdrop.Visible && player.GetAttribute("ActiveWheel") !== "Emoji") {
		closeWheel();
	}
});

UserInputService.InputBegan.Connect((input, gameProcessedEvent) => {
	if (gameProcessedEvent || UserInputService.GetFocusedTextBox()) {
		return;
	}

	if (input.KeyCode === Enum.KeyCode.G) {
		if (backdrop.Visible) {
			closeWheel();
		} else {
			openWheel();
		}
	} else if (input.KeyCode === Enum.KeyCode.Escape && backdrop.Visible) {
		closeWheel();
	}
});

player.CharacterAdded.Connect(() => {
	if (backdrop.Visible) {
		closeWheel();
	}
});
