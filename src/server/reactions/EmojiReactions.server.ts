/**
 * Server script handling ShowEmoji remote requests and rendering timed floating emoji billboards above players' characters.
 */
import { EMOJIS } from "../../shared/emojis/Emojis";

const Players = game.GetService("Players");
const ReplicatedStorage = game.GetService("ReplicatedStorage");
const TweenService = game.GetService("TweenService");

const EMOJI_COOLDOWN = 0.5;
const EMOJI_DISPLAY_DURATION = 2.5;
const EMOJI_FADE_DURATION = 0.5;

const existingRemote = ReplicatedStorage.FindFirstChild("ShowEmoji");
let showEmojiRemote: RemoteEvent;
if (existingRemote) {
	if (!existingRemote.IsA("RemoteEvent")) {
		warn('Cannot create emoji reaction handler: "ShowEmoji" is not a RemoteEvent.');
		throw 'Cannot create emoji reaction handler: "ShowEmoji" is not a RemoteEvent.';
	}
	showEmojiRemote = existingRemote;
} else {
	showEmojiRemote = new Instance("RemoteEvent");
	showEmojiRemote.Name = "ShowEmoji";
	showEmojiRemote.Parent = ReplicatedStorage;
}

const activeBillboards = new Map<Player, BillboardGui>();
const lastEmojiAt = new Map<Player, number>();

function clearPlayerEmoji(player: Player): void {
	const existing = activeBillboards.get(player);
	activeBillboards.delete(player);
	if (existing?.Parent) {
		existing.Destroy();
	}
}

function bindPlayer(player: Player): void {
	player.CharacterRemoving.Connect(() => {
		clearPlayerEmoji(player);
		lastEmojiAt.delete(player);
	});
}

Players.GetPlayers().forEach(bindPlayer);
Players.PlayerAdded.Connect(bindPlayer);
Players.PlayerRemoving.Connect((player) => {
	clearPlayerEmoji(player);
	lastEmojiAt.delete(player);
});

showEmojiRemote.OnServerEvent.Connect((player, emojiName) => {
	if (!typeIs(emojiName, "string")) {
		return;
	}
	const emojiDef = EMOJIS.find((entry) => entry.name === emojiName);
	if (!emojiDef) {
		return;
	}

	const now = os.clock();
	if (now - (lastEmojiAt.get(player) ?? -math.huge) < EMOJI_COOLDOWN) {
		return;
	}

	const character = player.Character;
	const humanoid = character?.FindFirstChildWhichIsA("Humanoid", true);
	const head = character?.FindFirstChild("Head", true);
	const root = character?.FindFirstChild("HumanoidRootPart", true);
	const adornee = head?.IsA("BasePart") ? head : root?.IsA("BasePart") ? root : undefined;
	if (!character || !humanoid || humanoid.Health <= 0 || !adornee) {
		return;
	}

	lastEmojiAt.set(player, now);
	clearPlayerEmoji(player);

	const billboard = new Instance("BillboardGui");
	billboard.Name = "EmojiReactionBillboard";
	billboard.Adornee = adornee;
	billboard.Size = UDim2.fromScale(2.8, 2.8);
	billboard.StudsOffset = new Vector3(0, 2.4, 0);
	billboard.MaxDistance = 80;
	billboard.AlwaysOnTop = false;
	billboard.Parent = character;

	const imageLabel = new Instance("ImageLabel");
	imageLabel.Name = "EmojiImage";
	imageLabel.Size = UDim2.fromScale(1, 1);
	imageLabel.BackgroundTransparency = 1;
	imageLabel.BorderSizePixel = 0;
	imageLabel.Image = emojiDef.image;
	imageLabel.ScaleType = Enum.ScaleType.Fit;
	imageLabel.ImageTransparency = 0;
	imageLabel.Parent = billboard;

	activeBillboards.set(player, billboard);

	const floatTween = TweenService.Create(
		billboard,
		new TweenInfo(EMOJI_DISPLAY_DURATION, Enum.EasingStyle.Quad, Enum.EasingDirection.Out),
		{ StudsOffset: new Vector3(0, 3.6, 0) },
	);
	floatTween.Play();

	task.delay(EMOJI_DISPLAY_DURATION - EMOJI_FADE_DURATION, () => {
		if (activeBillboards.get(player) !== billboard || !billboard.Parent) {
			return;
		}
		const fadeTween = TweenService.Create(
			imageLabel,
			new TweenInfo(EMOJI_FADE_DURATION, Enum.EasingStyle.Quad, Enum.EasingDirection.In),
			{ ImageTransparency: 1 },
		);
		fadeTween.Play();
	});

	task.delay(EMOJI_DISPLAY_DURATION, () => {
		if (activeBillboards.get(player) === billboard) {
			clearPlayerEmoji(player);
		}
	});
});
