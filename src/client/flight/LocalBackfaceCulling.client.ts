/**
 * Client-only render culling: parts behind the camera are kept physical/server-side,
 * but are excluded from local rendering instead of being repeatedly processed.
 */
const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");

const player = Players.LocalPlayer;
const UPDATE_INTERVAL = 0.5;
const MIN_CULL_DISTANCE = 12;
const BEHIND_DOT_THRESHOLD = -0.15;

const cachedParts = new Set<BasePart>();
const culledParts = new Set<BasePart>();

function isLocalCharacterPart(part: BasePart): boolean {
	const character = player.Character;
	return character !== undefined && part.IsDescendantOf(character);
}

function trackPart(instance: Instance): void {
	if (
		instance.IsA("BasePart") &&
		!instance.IsA("Terrain") &&
		instance.Parent !== undefined
	) {
		cachedParts.add(instance);
	}
}

function restorePart(part: BasePart): void {
	if (part.Parent) {
		part.LocalTransparencyModifier = 0;
	}
	culledParts.delete(part);
}

Workspace.GetDescendants().forEach(trackPart);
Workspace.DescendantAdded.Connect(trackPart);
Workspace.DescendantRemoving.Connect((instance) => {
	if (instance.IsA("BasePart")) {
		restorePart(instance);
		cachedParts.delete(instance);
	}
});

let elapsed = 0;
RunService.RenderStepped.Connect((deltaTime) => {
	elapsed += deltaTime;
	if (elapsed < UPDATE_INTERVAL) {
		return;
	}
	elapsed = 0;

	const camera = Workspace.CurrentCamera;
	if (!camera) {
		return;
	}

	const cameraPosition = camera.CFrame.Position;
	const cameraLook = camera.CFrame.LookVector;

	cachedParts.forEach((part) => {
		if (!part.Parent || isLocalCharacterPart(part)) {
			if (culledParts.has(part)) {
				restorePart(part);
			}
			return;
		}

		const offset = part.Position.sub(cameraPosition);
		const distance = offset.Magnitude;
		const isBehind =
			distance > MIN_CULL_DISTANCE &&
			distance > 0.001 &&
			cameraLook.Dot(offset.Unit) < BEHIND_DOT_THRESHOLD;

		if (isBehind) {
			if (!culledParts.has(part)) {
				part.LocalTransparencyModifier = 1;
				culledParts.add(part);
			}
		} else if (culledParts.has(part)) {
			restorePart(part);
		}
	});

	culledParts.forEach((part) => {
		if (!part.Parent) {
			cachedParts.delete(part);
			culledParts.delete(part);
		}
	});
});

player.CharacterAdded.Connect(() => {
	culledParts.forEach((part) => {
		if (isLocalCharacterPart(part)) {
			restorePart(part);
		}
	});
});
