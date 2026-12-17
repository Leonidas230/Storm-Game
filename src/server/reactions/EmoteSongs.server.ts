/**
 * Server script handling PlayEmoteSong remote requests, playing looped emote audio on characters and stopping it on movement or jump.
 */
import { EMOTES } from "../../shared/emotes/Emotes";

const Players = game.GetService("Players");
const ReplicatedStorage = game.GetService("ReplicatedStorage");

const existingRemote = ReplicatedStorage.FindFirstChild("PlayEmoteSong");
let playEmoteSong: RemoteEvent;
if (existingRemote) {
	if (!existingRemote.IsA("RemoteEvent")) {
		warn('Cannot create emote song handler: "PlayEmoteSong" is not a RemoteEvent.');
		throw 'Cannot create emote song handler: "PlayEmoteSong" is not a RemoteEvent.';
	}
	playEmoteSong = existingRemote;
} else {
	playEmoteSong = new Instance("RemoteEvent");
	playEmoteSong.Name = "PlayEmoteSong";
	playEmoteSong.Parent = ReplicatedStorage;
}

const activeSounds = new Map<Player, Sound>();
const songConnections = new Map<Player, RBXScriptConnection[]>();
const lastPlayedAt = new Map<Player, number>();

function disconnectSongConnections(player: Player): void {
	const connections = songConnections.get(player);
	songConnections.delete(player);
	connections?.forEach((connection) => connection.Disconnect());
}

function stopPlayerSong(player: Player): void {
	const sound = activeSounds.get(player);
	activeSounds.delete(player);
	disconnectSongConnections(player);
	if (sound?.Parent) {
		sound.Stop();
		sound.Destroy();
	}
}

function bindPlayer(player: Player): void {
	player.CharacterRemoving.Connect(() => {
		stopPlayerSong(player);
		lastPlayedAt.delete(player);
	});
}

Players.GetPlayers().forEach(bindPlayer);
Players.PlayerAdded.Connect(bindPlayer);
Players.PlayerRemoving.Connect((player) => {
	stopPlayerSong(player);
	lastPlayedAt.delete(player);
});

playEmoteSong.OnServerEvent.Connect((player, emoteName) => {
	if (!typeIs(emoteName, "string")) {
		return;
	}
	const emote = EMOTES.find((entry) => entry.name === emoteName);
	if (!emote) {
		return;
	}

	const now = os.clock();
	if (now - (lastPlayedAt.get(player) ?? -math.huge) < 0.75) {
		return;
	}

	const character = player.Character;
	const humanoid = character?.FindFirstChildWhichIsA("Humanoid", true);
	const root = character?.FindFirstChild("HumanoidRootPart", true);
	if (
		!character ||
		!humanoid ||
		humanoid.Health <= 0 ||
		humanoid.MoveDirection.Magnitude > 0.1 ||
		humanoid.GetState() === Enum.HumanoidStateType.Jumping ||
		!root?.IsA("BasePart")
	) {
		return;
	}

	lastPlayedAt.set(player, now);
	stopPlayerSong(player);

	const sound = new Instance("Sound");
	sound.Name = "EmoteSong";
	sound.SoundId = `rbxassetid://${emote.songId}`;
	sound.Volume = 0.4;
	sound.Looped = true;
	sound.RollOffMaxDistance = 80;
	sound.EmitterSize = 8;
	sound.Parent = root;
	activeSounds.set(player, sound);
	songConnections.set(player, [
		humanoid.Running.Connect((speed) => {
			if (speed > 0.1) {
				stopPlayerSong(player);
			}
		}),
		humanoid.StateChanged.Connect((_, state) => {
			if (state === Enum.HumanoidStateType.Jumping) {
				stopPlayerSong(player);
			}
		}),
	]);
	sound.Ended.Connect(() => {
		if (activeSounds.get(player) === sound) {
			activeSounds.delete(player);
			disconnectSongConnections(player);
		}
		sound.Destroy();
	});
	sound.Play();
});
