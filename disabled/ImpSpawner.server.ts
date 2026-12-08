/**
 * Disabled server script that loads imp NPC rig templates and plans/spawns imp placements across the main floor.
 */
import { getFloorSurfaceLayout, getFloorSurfacePosition } from "./FloorSurface";

const AssetService = game.GetService("AssetService");
const ServerStorage = game.GetService("ServerStorage");
const Workspace = game.GetService("Workspace");

const PLACEMENT_ATTEMPTS = 60; 
const EXTRA_IMP_COUNT = 150;
const ENABLE_EXTRA_IMP_SPAWNING = false;
const PREFERRED_IMP_SPACING = 200;
const SPAWN_GRID_LAYOUT_ATTEMPTS = 100;
const IMP_ROOT_CLEARANCE = 4;
const FALLBACK_MINIMUM_SPACING = 8;

/** Planned world spawn positions, marker positions, and spacing calculated for imp placement. */
interface ImpSpawnPlan {
	positions: Vector3[];
	markerPositions: Vector3[];
	spacing: number;
}

const IMP_ASSET_IDS = [
	{ name: "Imp1", assetId: 99581582045896 },
	{ name: "Imp2", assetId: 103115873710340 },
	{ name: "Imp3", assetId: 97326570689480 },
	{ name: "Imp4", assetId: 111308084167289 },
	{ name: "Imp5", assetId: 78941858894572 },
];

const spawnedImps = new Set<Model>();
const impTemplates: Model[] = [];
let spawnAttemptConnection: RBXScriptConnection | undefined;
let hasSpawned = false;

function getMainFloor(): BasePart | undefined {
	const floor2 = Workspace.FindFirstChild("MainFloor2", true);
	if (floor2?.IsA("BasePart")) {
		return floor2;
	}

	const floor = Workspace.FindFirstChild("MainFloor", true);
	return floor?.IsA("BasePart") ? floor : undefined;
}

function findImpRig(instance: Instance): Model | undefined {
	for (const child of instance.GetChildren()) {
		const rig = findImpRig(child);
		if (rig) {
			return rig;
		}
	}

	if (instance.IsA("Model") && instance.FindFirstChild("HumanoidRootPart", true)?.IsA("BasePart")) {
		return instance;
	}
}

function loadImpTemplates(): void {
	IMP_ASSET_IDS.forEach(({ name, assetId }) => {
		const [success, asset] = pcall(() => AssetService.LoadAssetAsync(assetId));
		if (!success) {
			warn(`Failed to load ${name} imp asset ${assetId}: ${tostring(asset)}`);
			return;
		}
		if (!asset) {
			warn(`${name} imp asset ${assetId} was not available.`);
			return;
		}

		const rig = findImpRig(asset);
		if (!rig) {
			asset.Destroy();
			warn(`${name} imp asset ${assetId} has no model with a HumanoidRootPart.`);
			return;
		}

		rig.Name = `IMP_${name}`;
		rig.Parent = ServerStorage;
		if (rig !== asset) {
			asset.Destroy();
		}
		impTemplates.push(rig);
	});
}

function getSpawnGridLayout(
	floor: BasePart,
	spacing: number,
	offsetX: number,
	offsetZ: number,
): Vector3[] {
	const marginX = math.min(8, floor.Size.X / 10);
	const marginZ = math.min(8, floor.Size.Z / 10);
	const halfSizeX = math.max(0, floor.Size.X / 2 - marginX);
	const halfSizeZ = math.max(0, floor.Size.Z / 2 - marginZ);
	const rowSpacing = spacing * 0.8660254037844386;
	const positions: Vector3[] = [];
	let row = 0;

	for (let localZ = -halfSizeZ + offsetZ; localZ <= halfSizeZ; localZ += rowSpacing) {
		const stagger = row % 2 === 0 ? 0 : spacing / 2;
		for (
			let localX = -halfSizeX + offsetX + stagger;
			localX <= halfSizeX;
			localX += spacing
		) {
			positions.push(
				floor.CFrame.PointToWorldSpace(
					new Vector3(localX, floor.Size.Y / 2 + 0.5, localZ),
				),
			);
		}
		row++;
	}

	return positions;
}

function getMinimumSafeSpacing(): number {
	let minimumSpacing = FALLBACK_MINIMUM_SPACING;
	impTemplates.forEach((template) => {
		const root = template.FindFirstChild("HumanoidRootPart", true);
		if (!root?.IsA("BasePart")) {
			return;
		}
		minimumSpacing = math.max(
			minimumSpacing,
			math.max(root.Size.X, root.Size.Z) + IMP_ROOT_CLEARANCE,
		);
	});
	return minimumSpacing;
}


function getSpawnPositions(floor: BasePart): Vector3[] {
	const separation = getMinimumSafeSpacing();
	const separationSq = separation * separation;
	const positions: Vector3[] = [];
	const surface = getFloorSurfaceLayout(floor);
	const maximumRadius = surface.radius;
	let placed = 0;
	let blockedByWorld = 0;
	let rejectedAsTooClose = 0;
	const maximumAttempts = PLACEMENT_ATTEMPTS * 7;
	const obstacleParams = new OverlapParams();
	obstacleParams.FilterType = Enum.RaycastFilterType.Exclude;
	obstacleParams.FilterDescendantsInstances = [floor];
	const obstacleSize = new Vector3(separation, 12, separation);

	for (let attempt = 0; attempt < maximumAttempts && placed < EXTRA_IMP_COUNT; attempt++) {
		const angle = math.random() * math.pi * 2;
		const distance = maximumRadius * math.sqrt(math.random());
		const ground = getFloorSurfacePosition(
			floor,
			surface,
			math.cos(angle) * distance,
			math.sin(angle) * distance,
		);

		const obstacleBounds = new CFrame(ground.add(new Vector3(0, obstacleSize.Y / 2, 0)));
		const collidesWithWorld = Workspace.GetPartBoundsInBox(
			obstacleBounds,
			obstacleSize,
			obstacleParams,
		).some((part) => part.CanCollide);
		if (collidesWithWorld) {
			blockedByWorld++;
			continue;
		}

		const tooClose = positions.some((other) => {
			const dx = other.X - ground.X;
			const dz = other.Z - ground.Z;
			return dx * dx + dz * dz < separationSq;
		});
		if (tooClose) {
			rejectedAsTooClose++;
			continue;
		}

		positions.push(ground);
		placed++;
	}

	if (placed < EXTRA_IMP_COUNT) {
		warn(
			`Main floor only fit ${placed}/${EXTRA_IMP_COUNT} imps after ${maximumAttempts} attempts (floor radius ${maximumRadius}, spacing ${separation}, blocked by world ${blockedByWorld}, too close ${rejectedAsTooClose}).`,
		);
	}

	return positions;
}

function debugFloor(): BasePart | undefined {
	const floor = getMainFloor();
	if (floor?.IsA("BasePart")) {
		warn(`[Debug] Floor ${floor.GetFullName()} at ${floor.Position}, size ${floor.Size}, CanQuery=${floor.CanQuery}.`);
		return floor;
	} else {
		warn("[Debug] No MainFloor2 / MainFloor found.");
	}
}

function spawnExtraImps(): boolean {
	if (hasSpawned) {
		return true;
	}
	
	const floor = debugFloor();

	if (!floor || impTemplates.size() === 0) {
		return false;
	}

	const positions = getSpawnPositions(floor);
	if (positions.size() === 0) {
		return false; // ground probably not loaded yet, will retry
	}

	positions.forEach((spawnPosition, index) => {
		const template = impTemplates[index % impTemplates.size()];
		const clone = template.Clone();

		const root = clone.FindFirstChild("HumanoidRootPart", true);
		if (!root?.IsA("BasePart")) {
			clone.Destroy();
			return;
		}

		let humanoid = clone.FindFirstChildWhichIsA("Humanoid", true);
		if (!humanoid) {
			humanoid = new Instance("Humanoid");
			humanoid.Name = "Humanoid";
			humanoid.Parent = clone;
		}
		humanoid.RequiresNeck = false;

		const yaw = math.random() * math.pi * 2;
		clone.PivotTo(clone.GetPivot().mul(CFrame.Angles(0, yaw, 0)));

		const standHeight = humanoid.HipHeight + root.Size.Y / 2 + 0.5;
		const targetRootPosition = spawnPosition.add(new Vector3(0, standHeight, 0));
		clone.PivotTo(clone.GetPivot().add(targetRootPosition.sub(root.Position)));

		clone.Name = `${template.Name}_Spawn${index + 1}`;
		clone.SetAttribute("ImpMinimumSeparation", getMinimumSafeSpacing());
		clone.Parent = Workspace;
		spawnedImps.add(clone);
	});

	hasSpawned = spawnedImps.size() > 0;
	print(`Imp spawner created ${spawnedImps.size()} imps around ${floor.Name}.`);
	return hasSpawned;
}

function trySpawn(attempt = 0): void {
	if (spawnExtraImps() || attempt >= 10) {
		return;
	}
	// Map or streaming may not be ready yet; retry shortly.
	task.delay(2, () => trySpawn(attempt + 1));
}

if (ENABLE_EXTRA_IMP_SPAWNING) {
	loadImpTemplates();
	task.defer(trySpawn);
}