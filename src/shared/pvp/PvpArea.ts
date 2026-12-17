/**
 * Shared spatial helpers for locating the workspace PvP zone and testing whether positions or players are inside it.
 */
const Workspace = game.GetService("Workspace");

export const PVP_AREA_NAME = "PVP Area";
const BOTTOM_MARGIN_STUDS = 5;

let cachedPvpArea: BasePart | undefined;
let cachedCFrame = new CFrame();
let cachedSize = Vector3.zero;
let cachedHalfX = 0;
let cachedHalfY = 0;
let cachedHalfZ = 0;
let cachedRayParams: RaycastParams | undefined;

function cachePvpArea(part: BasePart): void {
	cachedPvpArea = part;
	cachedCFrame = part.CFrame;
	cachedSize = part.Size;
	const right = cachedCFrame.RightVector;
	const up = cachedCFrame.UpVector;
	const look = cachedCFrame.LookVector;
	cachedHalfX = (math.abs(right.X) * cachedSize.X + math.abs(up.X) * cachedSize.Y + math.abs(look.X) * cachedSize.Z) / 2;
	cachedHalfY = (math.abs(right.Y) * cachedSize.X + math.abs(up.Y) * cachedSize.Y + math.abs(look.Y) * cachedSize.Z) / 2;
	cachedHalfZ = (math.abs(right.Z) * cachedSize.X + math.abs(up.Z) * cachedSize.Y + math.abs(look.Z) * cachedSize.Z) / 2;

	if (part.CanQuery) {
		cachedRayParams = new RaycastParams();
		cachedRayParams.FilterType = Enum.RaycastFilterType.Include;
		cachedRayParams.FilterDescendantsInstances = [part];
	} else {
		cachedRayParams = undefined;
	}
}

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
	const part = findPvpAreaInWorkspace();
	if (part) {
		cachePvpArea(part);
	}
	return part;
}

Workspace.DescendantAdded.Connect((descendant) => {
	if (descendant.Name === PVP_AREA_NAME && descendant.IsA("BasePart")) {
		if (!cachedPvpArea || descendant.IsA("UnionOperation")) {
			cachePvpArea(descendant);
		}
	}
});

Workspace.DescendantRemoving.Connect((descendant) => {
	if (descendant === cachedPvpArea) {
		cachedPvpArea = undefined;
		cachedRayParams = undefined;
	}
});

export function isPositionInPvpArea(position: Vector3): boolean {
	const pvpArea = getPvpAreaPart();
	if (!pvpArea) {
		return false;
	}

	if (pvpArea.CFrame !== cachedCFrame || pvpArea.Size !== cachedSize) {
		cachePvpArea(pvpArea);
	}

	const center = cachedCFrame.Position;
	const minY = center.Y - cachedHalfY;
	const maxY = center.Y + cachedHalfY;

	if (
		math.abs(position.X - center.X) > cachedHalfX ||
		math.abs(position.Z - center.Z) > cachedHalfZ ||
		position.Y < minY - BOTTOM_MARGIN_STUDS
	) {
		return false;
	}

	if (!cachedRayParams) {
		return true;
	}

	const rayOrigin = new Vector3(position.X, maxY + 2, position.Z);
	const rayDirection = new Vector3(0, -(cachedHalfY * 2 + 4), 0);
	const result = Workspace.Raycast(rayOrigin, rayDirection, cachedRayParams);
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
