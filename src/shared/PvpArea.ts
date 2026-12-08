/**
 * Shared spatial helpers for locating the workspace PvP zone and testing whether positions or players are inside it.
 */
const Workspace = game.GetService("Workspace");

export const PVP_AREA_NAME = "PVP Area";
const BOTTOM_MARGIN_STUDS = 5;

let cachedPvpArea: BasePart | undefined;

function findPvpAreaInWorkspace(): BasePart | undefined {
	let fallbackPart: BasePart | undefined;
	for (const descendant of Workspace.GetDescendants()) {
		if (descendant.Name === PVP_AREA_NAME) {
			if (descendant.IsA("UnionOperation")) {
				return descendant;
			}
			if (!fallbackPart && descendant.IsA("BasePart")) {
				fallbackPart = descendant;
			}
		}
	}
	return fallbackPart;
}

export function getPvpAreaPart(): BasePart | undefined {
	if (cachedPvpArea && cachedPvpArea.Parent && cachedPvpArea.Name === PVP_AREA_NAME) {
		return cachedPvpArea;
	}
	cachedPvpArea = findPvpAreaInWorkspace();
	return cachedPvpArea;
}

Workspace.DescendantAdded.Connect((descendant) => {
	if (descendant.Name === PVP_AREA_NAME && descendant.IsA("BasePart")) {
		if (!cachedPvpArea || descendant.IsA("UnionOperation")) {
			cachedPvpArea = descendant;
		}
	}
});

Workspace.DescendantRemoving.Connect((descendant) => {
	if (descendant === cachedPvpArea) {
		cachedPvpArea = undefined;
	}
});

export function isPositionInPvpArea(position: Vector3): boolean {
	const pvpArea = getPvpAreaPart();
	if (!pvpArea) {
		return false;
	}

	const cframe = pvpArea.CFrame;
	const size = pvpArea.Size;
	const right = cframe.RightVector;
	const up = cframe.UpVector;
	const look = cframe.LookVector;

	const halfX = (math.abs(right.X) * size.X + math.abs(up.X) * size.Y + math.abs(look.X) * size.Z) / 2;
	const halfY = (math.abs(right.Y) * size.X + math.abs(up.Y) * size.Y + math.abs(look.Y) * size.Z) / 2;
	const halfZ = (math.abs(right.Z) * size.X + math.abs(up.Z) * size.Y + math.abs(look.Z) * size.Z) / 2;

	const center = cframe.Position;
	const minY = center.Y - halfY;
	const maxY = center.Y + halfY;

	if (
		math.abs(position.X - center.X) > halfX ||
		math.abs(position.Z - center.Z) > halfZ ||
		position.Y < minY - BOTTOM_MARGIN_STUDS
	) {
		return false;
	}

	if (!pvpArea.CanQuery) {
		return true;
	}

	const rayParams = new RaycastParams();
	rayParams.FilterType = Enum.RaycastFilterType.Include;
	rayParams.FilterDescendantsInstances = [pvpArea];

	const rayOrigin = new Vector3(position.X, maxY + 2, position.Z);
	const rayDirection = new Vector3(0, -(halfY * 2 + 4), 0);
	const result = Workspace.Raycast(rayOrigin, rayDirection, rayParams);
	return result !== undefined;
}

export function getCharacterPosition(character: Model): Vector3 | undefined {
	const root = character.FindFirstChild("HumanoidRootPart", true);
	if (root?.IsA("BasePart")) {
		return root.Position;
	}
	return character.GetPivot().Position;
}

export function isPlayerInPvpArea(player: Player): boolean {
	const character = player.Character;
	if (!character) {
		return false;
	}
	const position = getCharacterPosition(character);
	if (!position) {
		return false;
	}
	return isPositionInPvpArea(position);
}
