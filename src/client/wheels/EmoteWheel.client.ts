/**
 * Client UI script implementing the radial emote wheel (toggled with F) that plays emote animations and triggers emote songs.
 */
import { EMOTES } from "../../shared/emotes/Emotes";

const Players = game.GetService("Players");
const ReplicatedStorage = game.GetService("ReplicatedStorage");
const UserInputService = game.GetService("UserInputService");
const ContentProvider = game.GetService("ContentProvider");
const Workspace = game.GetService("Workspace");

const player = Players.LocalPlayer;
const playerGui = player.WaitForChild("PlayerGui") as PlayerGui;
const playEmoteSong = ReplicatedStorage.WaitForChild("PlayEmoteSong") as RemoteEvent;

const existingGui = playerGui.FindFirstChild("EmoteWheelGui");
existingGui?.Destroy();

const screenGui = new Instance("ScreenGui");
screenGui.Name = "EmoteWheelGui";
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
title.Position = UDim2.fromOffset(12, 35);
title.Size = new UDim2(1, -24, 0, 30);
title.BackgroundTransparency = 1;
title.Font = Enum.Font.GothamBold;
title.Text = "EMOTES";
title.TextColor3 = Color3.fromRGB(130, 198, 255);
title.TextSize = 20;
title.ZIndex = 3;
title.Parent = center;

const selectedEmote = new Instance("TextLabel");
selectedEmote.Name = "SelectedEmote";
selectedEmote.Position = UDim2.fromOffset(12, 72);
selectedEmote.Size = new UDim2(1, -24, 0, 44);
selectedEmote.BackgroundTransparency = 1;
selectedEmote.Font = Enum.Font.GothamBold;
selectedEmote.Text = "Choose an emote";
selectedEmote.TextColor3 = Color3.fromRGB(245, 248, 255);
selectedEmote.TextSize = 16;
selectedEmote.TextWrapped = true;
selectedEmote.ZIndex = 3;
selectedEmote.Parent = center;

const hint = new Instance("TextLabel");
hint.Name = "Hint";
hint.Position = UDim2.fromOffset(12, 126);
hint.Size = new UDim2(1, -24, 0, 24);
hint.BackgroundTransparency = 1;
hint.Font = Enum.Font.Gotham;
hint.Text = "F or ESC to close";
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

const radius = 207;
EMOTES.forEach((emote, index) => {
	const angle = math.rad(-90 + index * 45);
	const button = new Instance("TextButton");
	button.Name = `${emote.name}Button`;
	button.AnchorPoint = new Vector2(0.5, 0.5);
	button.Position = new UDim2(0.5, math.cos(angle) * radius, 0.5, math.sin(angle) * radius);
	button.Size = UDim2.fromOffset(138, 78);
	button.BackgroundColor3 = Color3.fromRGB(31, 43, 62);
	button.BorderSizePixel = 0;
	button.AutoButtonColor = true;
	button.Font = Enum.Font.GothamBold;
	button.Text = emote.name;
	button.TextColor3 = Color3.fromRGB(245, 248, 255);
	button.TextSize = 15;
	button.TextWrapped = true;
	button.ZIndex = 2;
	button.Parent = wheel;

	const corner = new Instance("UICorner");
	corner.CornerRadius = new UDim(0, 12);
	corner.Parent = button;

	const stroke = new Instance("UIStroke");
	stroke.Color = Color3.fromRGB(98, 133, 178);
	stroke.Thickness = 1;
	stroke.Parent = button;

	button.MouseEnter.Connect(() => {
		selectedEmote.Text = emote.name;
	});
	button.Activated.Connect(() => {
		playEmote(emote);
		closeWheel();
	});
});

let activeEmoteTrack: AnimationTrack | undefined;
let activeEmoteConnections: RBXScriptConnection[] = [];
let previousMouseBehavior = UserInputService.MouseBehavior;
let previousMouseIconEnabled = UserInputService.MouseIconEnabled;

function disconnectEmoteConnections(): void {
	activeEmoteConnections.forEach((connection) => connection.Disconnect());
	activeEmoteConnections = [];
}

function stopActiveEmote(): void {
	const track = activeEmoteTrack;
	activeEmoteTrack = undefined;
	disconnectEmoteConnections();
	track?.Stop(0.1);
}

function openWheel(): void {
	player.SetAttribute("ActiveWheel", "Emote");
	previousMouseBehavior = UserInputService.MouseBehavior;
	previousMouseIconEnabled = UserInputService.MouseIconEnabled;
	UserInputService.MouseBehavior = Enum.MouseBehavior.Default;
	UserInputService.MouseIconEnabled = true;
	selectedEmote.Text = "Choose an emote";
	backdrop.Visible = true;
}

function closeWheel(): void {
	if (!backdrop.Visible) {
		return;
	}
	backdrop.Visible = false;
	UserInputService.MouseBehavior = previousMouseBehavior;
	UserInputService.MouseIconEnabled = previousMouseIconEnabled;
	if (player.GetAttribute("ActiveWheel") === "Emote") {
		player.SetAttribute("ActiveWheel", undefined);
	}
}

player.GetAttributeChangedSignal("ActiveWheel").Connect(() => {
	if (backdrop.Visible && player.GetAttribute("ActiveWheel") !== "Emote") {
		closeWheel();
	}
});

function playEmote(emote: (typeof EMOTES)[number]): void {
	const character = player.Character;
	const humanoid = character?.FindFirstChildWhichIsA("Humanoid", true);
	if (!character || !humanoid || humanoid.Health <= 0) {
		warn(`Cannot play emote "${emote.name}": the character has no living Humanoid.`);
		return;
	}
	if (
		humanoid.MoveDirection.Magnitude > 0.1 ||
		humanoid.GetState() === Enum.HumanoidStateType.Jumping
	) {
		return;
	}

	let animator = humanoid.FindFirstChildOfClass("Animator");
	if (!animator) {
		const animatorInstance = humanoid.WaitForChild("Animator", 5);
		if (animatorInstance?.IsA("Animator")) {
			animator = animatorInstance;
		}
	}
	if (!animator) {
		warn(`Cannot play emote "${emote.name}": the Humanoid has no Animator.`);
		return;
	}

	const animation = new Instance("Animation");
	animation.AnimationId = `rbxassetid://${emote.animationId}`;
	const [preloaded, preloadError] = pcall(() => ContentProvider.PreloadAsync([animation]));
	if (!preloaded) {
		animation.Destroy();
		warn(`Failed to preload emote animation ${emote.animationId}: ${tostring(preloadError)}`);
		return;
	}

	const [loaded, track] = pcall(() => animator!.LoadAnimation(animation));
	animation.Destroy();
	if (!loaded) {
		warn(`Failed to load emote animation ${emote.animationId}: ${tostring(track)}`);
		return;
	}

	stopActiveEmote();
	track.Looped = true;
	track.Priority = Enum.AnimationPriority.Action4;
	activeEmoteTrack = track;
	activeEmoteConnections = [
		humanoid.Running.Connect((speed) => {
			if (speed > 0.1) {
				stopActiveEmote();
			}
		}),
		humanoid.StateChanged.Connect((_, state) => {
			if (state === Enum.HumanoidStateType.Jumping) {
				stopActiveEmote();
			}
		}),
	];
	track.Stopped.Connect(() => {
		if (activeEmoteTrack === track) {
			activeEmoteTrack = undefined;
			disconnectEmoteConnections();
		}
		track.Destroy();
	});
	track.Play(0.1);
	playEmoteSong.FireServer(emote.name);
}

UserInputService.InputBegan.Connect((input, gameProcessedEvent) => {
	if (gameProcessedEvent || UserInputService.GetFocusedTextBox()) {
		return;
	}

	if (input.KeyCode === Enum.KeyCode.F) {
		if (backdrop.Visible) {
			closeWheel();
		} else {
			openWheel();
		}
	} else if (input.KeyCode === Enum.KeyCode.Escape && backdrop.Visible) {
		closeWheel();
	}
});

player.CharacterRemoving.Connect(() => {
	stopActiveEmote();
});

player.CharacterAdded.Connect(() => {
	if (backdrop.Visible) {
		closeWheel();
	}
});
