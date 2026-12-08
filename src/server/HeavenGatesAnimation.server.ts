/**
 * Server script that detects players near the HeavenGates workspace model and plays or stops its gate animation accordingly.
 */
const Players = game.GetService("Players");
const Workspace = game.GetService("Workspace");

const GATES_MODEL_NAME = "HeavenGates";
const GATES_ANIMATION_ID = 124334185293035;
const PROXIMITY_RADIUS = 20;
const PROXIMITY_CHECK_INTERVAL = 0.2;
const ANIMATION_FADE_TIME = 0.2;

let gatesModel: Model | undefined;
let animationTrack: AnimationTrack | undefined;
let wasPlayerNearby = false;
let elapsedSinceCheck = 0;

function isPlayerNearby(model: Model): boolean {
	const center = model.GetPivot().Position;
	return Players.GetPlayers().some((player) => {
		const character = player.Character;
		const root = character?.FindFirstChild("HumanoidRootPart");
		if (!root?.IsA("BasePart")) {
			return false;
		}
		return root.Position.sub(center).Magnitude <= PROXIMITY_RADIUS;
	});
}

function setupGates(model: Model): void {
	if (gatesModel) {
		return;
	}

	const animationHost =
		model.FindFirstChildWhichIsA("Humanoid", true) ??
		model.FindFirstChildWhichIsA("AnimationController", true) ??
		new Instance("AnimationController");
	if (!animationHost.Parent) {
		animationHost.Parent = model;
	}

	let animator = animationHost.FindFirstChildOfClass("Animator");
	if (!animator) {
		animator = new Instance("Animator");
		animator.Parent = animationHost;
	}

	const animation = new Instance("Animation");
	animation.AnimationId = `rbxassetid://${GATES_ANIMATION_ID}`;
	const [success, result] = pcall(() => animator.LoadAnimation(animation));
	animation.Destroy();
	if (!success) {
		warn(`Failed to load HeavenGates animation ${GATES_ANIMATION_ID}: ${tostring(result)}`);
		return;
	}

	gatesModel = model;
	animationTrack = result;
	animationTrack.Priority = Enum.AnimationPriority.Action;
	animationTrack.Looped = false;
}

function findGates(): void {
	const candidate = Workspace.FindFirstChild(GATES_MODEL_NAME, true);
	if (candidate?.IsA("Model")) {
		setupGates(candidate);
	}
}

findGates();
Workspace.DescendantAdded.Connect((descendant) => {
	if (descendant.IsA("Model") && descendant.Name === GATES_MODEL_NAME) {
		setupGates(descendant);
	}
});

game.GetService("RunService").Heartbeat.Connect((deltaTime) => {
	elapsedSinceCheck += deltaTime;
	if (elapsedSinceCheck < PROXIMITY_CHECK_INTERVAL) {
		return;
	}
	elapsedSinceCheck = 0;

	if (!gatesModel?.Parent || !animationTrack) {
		return;
	}

	const playerNearby = isPlayerNearby(gatesModel);
	if (playerNearby && !wasPlayerNearby) {
		animationTrack.Play(ANIMATION_FADE_TIME);
	} else if (!playerNearby && wasPlayerNearby) {
		animationTrack.Stop(ANIMATION_FADE_TIME);
	}
	wasPlayerNearby = playerNearby;
});
