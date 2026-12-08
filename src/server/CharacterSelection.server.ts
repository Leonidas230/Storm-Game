/**
 * Server script managing character selection (Rage, Flood, Rain), custom rig spawning, sprinting, and server-validated melee/arrow combat.
 */
import { getPvpAreaPart, isPlayerInPvpArea } from "../shared/PvpArea";

const Players = game.GetService("Players");
const ReplicatedStorage = game.GetService("ReplicatedStorage");
const AssetService = game.GetService("AssetService");
const RunService = game.GetService("RunService");
const ServerStorage = game.GetService("ServerStorage");
const Workspace = game.GetService("Workspace");

const RAIN_ARROW_ASSET_ID = 86369191745008;
const RAIN_ARROW_SPEED = 250;
const RAIN_ARROW_LIFETIME = 15;
const RIG_CHARACTERS = {
	Rage: { assetId: 86906253861216 },
	Flood: { assetId: 116034060175659 },
	Rain: { assetId: 76860276062667 },
};
const TEST_RIG_VISUAL_YAW_OFFSET_DEGREES = 90;
const TEST_RIG_WALK_SPEED = 16;
const TEST_RIG_SPRINT_SPEED = 40;

const characterLoadouts = [
	{ character: "Rage", weapon: "Fists", damage: 45, range: 6, cooldown: 0.6 },
	{ character: "Flood", weapon: "Sword", damage: 28, range: 12, cooldown: 0.3 },
	{ character: "Rain", weapon: "Bow", damage: 10, range: 250, cooldown: 0.1 },
];
const MELEE_HITBOX_ACTIVE_TIME = 0.2;
const MELEE_HITBOX_SAMPLE_INTERVAL = 0.05;
const MELEE_HITBOX_VISUAL_TIME = 4;

/** State for an active Rain bow arrow projectile simulated on the server. */
interface ArrowProjectile {
	player: Player;
	direction: Vector3;
	damage: number;
	expiresAt: number;
	raycastParams: RaycastParams;
}

const arrowProjectiles = new Map<Model, ArrowProjectile>();
let arrowTemplate: Model | undefined;

function getOrCreateRemoteEvent(name: string): RemoteEvent {
	const existing = ReplicatedStorage.FindFirstChild(name);
	if (existing) {
		if (existing.IsA("RemoteEvent")) {
			return existing;
		}

		error(`Cannot create ${name}: an instance with that name already exists.`);
	}

	const remoteEvent = new Instance("RemoteEvent");
	remoteEvent.Name = name;
	remoteEvent.Parent = ReplicatedStorage;
	return remoteEvent;
}

const selectionEvent = getOrCreateRemoteEvent("SelectCharacter");
const abilityEvent = getOrCreateRemoteEvent("UseCharacterAbility");
const sprintEvent = getOrCreateRemoteEvent("SetCharacterSprint");
const nextAttackTime = new Map<Player, number>();

/** Valid playable character rig identifiers mapped in RIG_CHARACTERS. */
type RigCharacterName = keyof typeof RIG_CHARACTERS;

function findRigCharacter(characterName: string): RigCharacterName | undefined {
	if (characterName === "Rage" || characterName === "Flood" || characterName === "Rain") {
		return characterName;
	}
}

function findLoadout(characterName: string): (typeof characterLoadouts)[number] | undefined {
	return characterLoadouts.find((loadout) => loadout.character === characterName);
}

function isManagedRig(character: Model): boolean {
	const assetId = character.GetAttribute("TestRigAssetId");
	return (
		assetId === RIG_CHARACTERS.Rage.assetId ||
		assetId === RIG_CHARACTERS.Flood.assetId ||
		assetId === RIG_CHARACTERS.Rain.assetId
	);
}

const rigTemplates = new Map<RigCharacterName, Model>();
const originalCharacters = new Map<Player, Model>();

function findHumanoidRig(instance: Instance): Model | undefined {
	for (const child of instance.GetChildren()) {
		const rig = findHumanoidRig(child);
		if (rig) {
			return rig;
		}
	}

	if (instance.IsA("Model") && instance.FindFirstChild("HumanoidRootPart", true)?.IsA("BasePart")) {
		return instance;
	}
}

function getTestRigTemplate(characterName: RigCharacterName): Model | undefined {
	const cachedTemplate = rigTemplates.get(characterName);
	if (cachedTemplate) {
		return cachedTemplate;
	}

	const assetId = RIG_CHARACTERS[characterName].assetId;
	const [success, asset] = pcall(() => AssetService.LoadAssetAsync(assetId));
	if (!success) {
		warn(`Failed to load ${characterName} rig asset ${assetId}: ${tostring(asset)}`);
		return;
	}
	if (!asset) {
		warn(`${characterName} rig asset ${assetId} was not available.`);
		return;
	}

	const rig = findHumanoidRig(asset);
	if (!rig) {
		asset.Destroy();
		warn(`${characterName} rig asset ${assetId} has no Humanoid rig with a HumanoidRootPart.`);
		return;
	}

	rig.GetDescendants().forEach((descendant) => {
		if (descendant.IsA("BaseScript") || descendant.IsA("ModuleScript")) {
			descendant.Destroy();
		}
	});

	if (rig.GetDescendants().filter((descendant) => descendant.IsA("Motor6D")).size() === 0) {
		warn(`${characterName} rig asset ${assetId} has no Motor6D joints; its animations may not move the body parts.`);
	}

	let humanoid = rig.FindFirstChildWhichIsA("Humanoid", true);
	if (!humanoid) {
		humanoid = new Instance("Humanoid");
		humanoid.RequiresNeck = false;
	}
	humanoid.Parent = rig;
	if (humanoid && !humanoid.FindFirstChildOfClass("Animator")) {
		const animator = new Instance("Animator");
		animator.Parent = humanoid;
	}

	rig.Name = `${characterName}RigTemplate`;
	rig.Parent = ServerStorage;
	if (rig !== asset) {
		asset.Destroy();
	}
	rigTemplates.set(characterName, rig);
	return rig;
}

function weldLooseRigParts(rig: Model, root: BasePart): number {
	const attachedParts = root.GetConnectedParts(true);
	attachedParts.push(root);
	const rigParts = rig.GetDescendants().filter((descendant) => descendant.IsA("BasePart"));
	let weldedCount = 0;

	rigParts.forEach((part) => {
		if (attachedParts.includes(part)) {
			return;
		}

		let nearestPart: BasePart | undefined;
		let nearestDistance = math.huge;
		attachedParts.forEach((attachedPart) => {
			const distance = part.Position.sub(attachedPart.Position).Magnitude;
			if (distance < nearestDistance) {
				nearestPart = attachedPart;
				nearestDistance = distance;
			}
		});

		if (!nearestPart) {
			warn(`Could not attach loose rig part ${part.Name}.`);
			return;
		}

		const weld = new Instance("WeldConstraint");
		weld.Name = "TestRigPartWeld";
		weld.Part0 = nearestPart;
		weld.Part1 = part;
		weld.Parent = part;
		attachedParts.push(part);
		part.GetConnectedParts(true).forEach((connectedPart) => {
			if (!attachedParts.includes(connectedPart)) {
				attachedParts.push(connectedPart);
			}
		});
		weldedCount++;
	});

	return weldedCount;
}

function configureTestRigMovement(character: Model): void {
	const humanoid = character.FindFirstChildOfClass("Humanoid");
	const root = character.FindFirstChild("HumanoidRootPart", true);
	if (!humanoid || !root?.IsA("BasePart")) {
		warn(`Cannot configure movement for test rig ${character.Name}: missing Humanoid or HumanoidRootPart.`);
		return;
	}

	character.GetDescendants().forEach((descendant) => {
		if (descendant.IsA("BasePart") && descendant !== root) {
			descendant.Massless = true;
		}
	});

	const volume = root.Size.X * root.Size.Y * root.Size.Z;
	const density = math.clamp(20 / volume, 0.01, 0.7);
	root.Massless = false;
	root.CustomPhysicalProperties = new PhysicalProperties(density, 0.7, 0, 1, 1);
	root.AssemblyLinearVelocity = Vector3.zero;
	root.AssemblyAngularVelocity = Vector3.zero;

	humanoid.WalkSpeed = TEST_RIG_WALK_SPEED;
	humanoid.UseJumpPower = true;
	humanoid.JumpPower = 50;
	humanoid.AutoRotate = true;
	humanoid.PlatformStand = false;
	humanoid.Sit = false;
}

function hideInactiveExpressions(rig: Model): void {
	const expressionNames = [
		"EAngry",
		"EClosed",
		"EExtra",
		"EJoy",
		"ESad",
		"MHappy",
		"MOHappy",
		"MOSad",
		"MSad",
		"MSurprise",
		"MTHappy",
		"MTSad",
	];

	rig.GetDescendants().forEach((instance) => {
		if (instance.Parent && expressionNames.includes(instance.Name)) {
			instance.Destroy();
		}
	});
}

function attachHatToHead(rig: Model): void {
	const head = rig.FindFirstChild("Head", true);
	const hat = rig.FindFirstChild("Hat", true);
	if (!head?.IsA("BasePart") || !hat?.IsA("BasePart")) {
		return;
	}

	rig.GetDescendants().forEach((joint) => {
		if (joint.IsA("JointInstance") && (joint.Part0 === hat || joint.Part1 === hat)) {
			joint.Destroy();
		} else if (joint.IsA("WeldConstraint") && (joint.Part0 === hat || joint.Part1 === hat)) {
			joint.Destroy();
		}
	});

	const heightAboveHead = head.Size.Y / 2 + hat.Size.Y / 2;
	const hatPosition = head.Position.add(new Vector3(0, heightAboveHead, 0));
	hat.CFrame = new CFrame(hatPosition).mul(head.CFrame.Rotation);
	hat.CanCollide = false;
	hat.Massless = true;

	const hatWeld = new Instance("WeldConstraint");
	hatWeld.Part0 = head;
	hatWeld.Part1 = hat;
	hatWeld.Parent = hat;
}

function replaceWithTestRig(
	player: Player,
	currentCharacter: Model,
	characterName: RigCharacterName,
): void {
	const assetId = RIG_CHARACTERS[characterName].assetId;
	if (currentCharacter.GetAttribute("TestRigAssetId") === assetId) {
		return;
	}

	const template = getTestRigTemplate(characterName);
	if (!template) {
		return;
	}

	const rig = template.Clone();
	const humanoid = rig.FindFirstChildOfClass("Humanoid");
	const root = rig.FindFirstChild("HumanoidRootPart", true);
	if (!humanoid || !root?.IsA("BasePart")) {
		rig.Destroy();
		warn(`Cloned ${characterName} rig asset ${assetId} is missing its Humanoid or HumanoidRootPart.`);
		return;
	}

	rig.Name = player.Name;
	rig.SetAttribute("TestRigAssetId", assetId);
	humanoid.DisplayName = characterName;
	humanoid.RequiresNeck = false;
	rig.PrimaryPart = root;
	rig.GetDescendants().forEach((descendant) => {
		if (descendant.IsA("BasePart")) {
			descendant.Anchored = false;
			descendant.CanCollide = false;
			descendant.CollisionGroup = "Default";
		}
	});
	root.Transparency = 1;
	root.CastShadow = false;
	root.CanTouch = true;
	root.CanCollide = false;

	const chest = rig.FindFirstChild("Chest", true);
	const rootHasJoint = rig.GetDescendants().some((joint) => {
		if (joint.IsA("JointInstance") || joint.IsA("WeldConstraint")) {
			return joint.Part0 === root || joint.Part1 === root;
		}
		return false;
	});
	if (chest?.IsA("BasePart") && !rootHasJoint) {
		const rootJoint = new Instance("Motor6D");
		rootJoint.Name = "RootJoint";
		rootJoint.Part0 = root;
		rootJoint.Part1 = chest;
		rootJoint.C0 = root.CFrame.ToObjectSpace(chest.CFrame);
		rootJoint.C1 = new CFrame();
		rootJoint.Parent = root;
	}

	rig.Parent = Workspace;
	const spawnAltitudeOffset = 0; // studs
	rig.PivotTo(new CFrame(0, spawnAltitudeOffset, 0).mul(currentCharacter.GetPivot()));
	const rootMotor = rig.GetDescendants().find((descendant) => {
		return (
			descendant.IsA("Motor6D") &&
			(descendant.Part0 === root || descendant.Part1 === root)
		);
	});
	if (rootMotor?.IsA("Motor6D")) {
		const yaw = math.rad(TEST_RIG_VISUAL_YAW_OFFSET_DEGREES);
		const worldYawAroundRoot = new CFrame(root.Position)
			.mul(CFrame.Angles(0, yaw, 0))
			.mul(new CFrame(root.Position).Inverse());
		if (rootMotor.Part0 === root) {
			const targetPart1 = root.CFrame.mul(rootMotor.C0).mul(rootMotor.C1.Inverse());
			const correctedPart1 = worldYawAroundRoot.mul(targetPart1);
			rootMotor.C0 = root.CFrame.ToObjectSpace(correctedPart1.mul(rootMotor.C1));
		} else {
			const targetPart0 = root.CFrame.mul(rootMotor.C1).mul(rootMotor.C0.Inverse());
			const correctedPart0 = worldYawAroundRoot.mul(targetPart0);
			rootMotor.C1 = root.CFrame.ToObjectSpace(correctedPart0.mul(rootMotor.C0));
		}
	} else {
		warn(`${characterName} rig ${assetId} has no root Motor6D to correct its facing direction.`);
	}
	hideInactiveExpressions(rig);
	attachHatToHead(rig);
	const weldedPartCount = weldLooseRigParts(rig, root);
	const [morphBoundsFrame, morphBoundsSize] = rig.GetBoundingBox();
	root.Size = new Vector3(2, 2, 1);
	const morphBottom = morphBoundsFrame.Position.Y - morphBoundsSize.Y / 2;
	humanoid.HipHeight = math.max(0, root.Position.Y - morphBottom - root.Size.Y / 2);
	if (weldedPartCount > 0) {
		print(`Attached ${weldedPartCount} loose parts on ${characterName} rig ${assetId}.`);
	}

	if (player.Character !== currentCharacter) {
		rig.Destroy();
		return;
	}

	if (!originalCharacters.has(player)) {
		originalCharacters.set(player, currentCharacter);
	}
	player.Character = rig;
	currentCharacter.Parent = ServerStorage;
	if (currentCharacter !== originalCharacters.get(player)) {
		currentCharacter.Destroy();
	}
	root.Anchored = false;
	root.CanCollide = true;
	root.CollisionGroup = "Default";
	configureTestRigMovement(rig);

	const [ownsNetwork, networkError] = pcall(() => root.SetNetworkOwner(player));
	if (!ownsNetwork) {
		warn(`Could not assign test rig network ownership to player ${player.UserId}: ${tostring(networkError)}`);
	}
}

function restorePlayerAvatar(player: Player, currentCharacter: Model): void {
	const originalCharacter = originalCharacters.get(player);
	if (!originalCharacter) {
		warn(`No saved avatar is available to restore for player ${player.UserId}.`);
		return;
	}

	originalCharacter.Parent = Workspace;
	originalCharacter.PivotTo(currentCharacter.GetPivot());

	if (player.Character !== currentCharacter) {
		originalCharacter.Parent = ServerStorage;
		return;
	}

	player.Character = originalCharacter;
	currentCharacter.Destroy();
	originalCharacters.delete(player);
}

function removePlayerWeaponTools(player: Player): void {
	const backpack = player.FindFirstChildOfClass("Backpack");
	const character = player.Character;
	const containers: Instance[] = [];

	if (backpack) {
		containers.push(backpack);
	}
	if (character) {
		containers.push(character);
	}

	containers.forEach((container) => {
		container.GetChildren().forEach((child) => {
			if (child.IsA("Tool") && (child.Name === "Sword" || child.Name === "Bow")) {
				child.Destroy();
			}
		});
	});
}

function getAttackOrigin(character: Model): CFrame | undefined {
	const head = character.FindFirstChild("Head");
	if (head?.IsA("BasePart")) {
		return head.CFrame;
	}

	const root = character.FindFirstChild("HumanoidRootPart");
	if (root?.IsA("BasePart")) {
		return root.CFrame;
	}
}

function getArrowChest(character: Model): BasePart | undefined {
	for (const partName of ["Chest", "UpperTorso", "Torso", "LowerTorso", "HumanoidRootPart", "Head"]) {
		const part = character.FindFirstChild(partName, true);
		if (part?.IsA("BasePart")) {
			return part;
		}
	}
}

function findArrowModel(instance: Instance): Model | undefined {
	if (instance.IsA("Model") && instance.GetDescendants().some((child) => child.IsA("BasePart"))) {
		return instance;
	}

	for (const child of instance.GetChildren()) {
		const model = findArrowModel(child);
		if (model) {
			return model;
		}
	}
}

function configureArrowModel(model: Model): void {
	model.GetDescendants().forEach((descendant) => {
		if (descendant.IsA("BaseScript") || descendant.IsA("ModuleScript")) {
			descendant.Destroy();
		} else if (descendant.IsA("BasePart")) {
			descendant.Anchored = true;
			descendant.CanCollide = false;
			descendant.CanTouch = false;
			descendant.CanQuery = false;
			descendant.Massless = true;
		}
	});
}

function loadArrowTemplate(): void {
	const [success, asset] = pcall(() => AssetService.LoadAssetAsync(RAIN_ARROW_ASSET_ID));
	if (!success) {
		warn(`Failed to load Rain arrow asset ${RAIN_ARROW_ASSET_ID}: ${tostring(asset)}`);
		return;
	}
	if (!asset) {
		warn(`Rain arrow asset ${RAIN_ARROW_ASSET_ID} was not available.`);
		return;
	}

	const arrowModel = findArrowModel(asset);
	if (!arrowModel) {
		asset.Destroy();
		warn(`Rain arrow asset ${RAIN_ARROW_ASSET_ID} has no model containing BaseParts.`);
		return;
	}

	configureArrowModel(arrowModel);
	arrowModel.Name = "RainArrowTemplate";
	arrowModel.Parent = ServerStorage;
	if (arrowModel !== asset) {
		asset.Destroy();
	}
	arrowTemplate = arrowModel;
}

function findImpFromHit(instance: Instance): Model | undefined {
	let candidate: Instance | undefined = instance;
	while (candidate && candidate !== Workspace) {
		if (candidate.IsA("Model") && candidate.Name.match("^IMP_").size() > 0) {
			return candidate;
		}
		candidate = candidate.Parent;
	}
}

function recordImpDamage(imp: Model | undefined, player: Player): void {
	if (imp) {
		imp.SetAttribute("LastDamagingUserId", player.UserId);
	}
}

function canDamageModel(attacker: Player, targetModel: Model): boolean {
	const targetPlayer = Players.GetPlayerFromCharacter(targetModel);
	if (!targetPlayer) {
		return true;
	}
	if (targetPlayer === attacker) {
		return false;
	}
	return isPlayerInPvpArea(attacker) && isPlayerInPvpArea(targetPlayer);
}

function fireArrow(
	player: Player,
	character: Model,
	origin: Vector3,
	direction: Vector3,
	damage: number,
): void {
	if (!arrowTemplate) {
		warn(`Cannot fire Rain's arrow because asset ${RAIN_ARROW_ASSET_ID} did not load.`);
		return;
	}

	const arrow = arrowTemplate.Clone();
	arrow.Name = "RainArrow";
	placeArrow(arrow, origin, direction);
	arrow.Parent = Workspace;

	const raycastParams = new RaycastParams();
	raycastParams.FilterType = Enum.RaycastFilterType.Exclude;
	const filterInstances: Instance[] = [character, arrow];
	const pvpArea = getPvpAreaPart();
	if (pvpArea && !pvpArea.CanCollide) {
		filterInstances.push(pvpArea);
	}
	raycastParams.FilterDescendantsInstances = filterInstances;
	arrowProjectiles.set(arrow, {
		player,
		direction,
		damage,
		expiresAt: os.clock() + RAIN_ARROW_LIFETIME,
		raycastParams,
	});
}

function placeArrow(arrow: Model, position: Vector3, direction: Vector3): void {
	const [boundingBox] = arrow.GetBoundingBox();
	const pivotOffset = arrow.GetPivot().ToObjectSpace(boundingBox);
	const targetFrame = CFrame.lookAt(position, position.add(direction)).mul(
		CFrame.Angles(math.rad(-90), 0, 0),
	);
	arrow.PivotTo(targetFrame.mul(pivotOffset.Inverse()));
}

function updateArrowProjectiles(deltaTime: number): void {
	const now = os.clock();
	arrowProjectiles.forEach((projectile, arrow) => {
		if (!arrow.Parent || now >= projectile.expiresAt) {
			arrow.Destroy();
			arrowProjectiles.delete(arrow);
			return;
		}

		const [boundingBox] = arrow.GetBoundingBox();
		const start = boundingBox.Position;
		const displacement = projectile.direction.mul(RAIN_ARROW_SPEED * deltaTime);
		const result = Workspace.Raycast(start, displacement, projectile.raycastParams);
		if (result) {
			placeArrow(arrow, result.Position, projectile.direction);
			const hitModel = result.Instance.FindFirstAncestorOfClass("Model");
			const hitPlayer = hitModel ? Players.GetPlayerFromCharacter(hitModel) : undefined;
			if (hitModel && hitPlayer) {
				const humanoid = hitModel.FindFirstChildWhichIsA("Humanoid", true);
				if (humanoid && humanoid.Health > 0 && canDamageModel(projectile.player, hitModel)) {
					humanoid.TakeDamage(projectile.damage);
				}
			} else {
				const imp = findImpFromHit(result.Instance);
				const humanoid = imp?.FindFirstChildWhichIsA("Humanoid", true);
				if (humanoid && humanoid.Health > 0) {
					recordImpDamage(imp, projectile.player);
					humanoid.TakeDamage(projectile.damage);
				}
			}
			arrow.Destroy();
			arrowProjectiles.delete(arrow);
			return;
		}

		const nextPosition = start.add(displacement);
		placeArrow(arrow, nextPosition, projectile.direction);
	});
}

loadArrowTemplate();
RunService.Heartbeat.Connect(updateArrowProjectiles);

function showMeleeHitbox(hitboxCFrame: CFrame, hitboxSize: Vector3): void {
	const hitbox = new Instance("Part");
	hitbox.Name = "MeleeAttackHitbox";
	hitbox.Size = hitboxSize;
	hitbox.CFrame = hitboxCFrame;
	hitbox.Color = Color3.fromRGB(255, 0, 0);
	hitbox.Material = Enum.Material.Neon;
	hitbox.Transparency = 1;
	hitbox.Anchored = true;
	hitbox.CanCollide = false;
	hitbox.CanTouch = false;
	hitbox.CanQuery = false;
	hitbox.CastShadow = false;
	hitbox.Parent = Workspace;
	task.delay(MELEE_HITBOX_VISUAL_TIME, () => hitbox.Destroy());
}

function performMeleeAttack(
	player: Player,
	character: Model,
	root: BasePart,
	damage: number,
	range: number,
	characterName: string,
): void {
	const chest = character.FindFirstChild("Chest", true);
	const hitboxOrigin = chest?.IsA("BasePart") ? chest : root;
	let direction = new Vector3(hitboxOrigin.CFrame.LookVector.X, 0, hitboxOrigin.CFrame.LookVector.Z);
	if (direction.Magnitude <= 0.001) {
		direction = new Vector3(root.CFrame.LookVector.X, 0, root.CFrame.LookVector.Z);
	}
	if (direction.Magnitude <= 0.001) {
		return;
	}
	direction = direction.Unit;

	const hitboxSize = new Vector3(4, 4, range);
	const overlapParams = new OverlapParams();
	overlapParams.FilterType = Enum.RaycastFilterType.Exclude;
	overlapParams.FilterDescendantsInstances = [character];
	const damagedHumanoids = new Set<Humanoid>();
	let lastVisualPosition: Vector3 | undefined;
	const startedAt = os.clock();

	task.spawn(() => {
		while (
			os.clock() - startedAt < MELEE_HITBOX_ACTIVE_TIME &&
			root.Parent &&
			player.Character === character &&
			player.GetAttribute("SelectedCharacter") === characterName
		) {
			const hitboxCenter = hitboxOrigin.Position.add(direction.mul(range / 2));
			const hitboxCFrame = CFrame.lookAt(hitboxCenter, hitboxCenter.add(direction));
			if (!lastVisualPosition || hitboxCenter.sub(lastVisualPosition).Magnitude > 0.1) {
				showMeleeHitbox(hitboxCFrame, hitboxSize);
				lastVisualPosition = hitboxCenter;
			}

			Workspace.GetPartBoundsInBox(hitboxCFrame, hitboxSize, overlapParams).forEach((part) => {
				const target = part.FindFirstAncestorOfClass("Model");
				const humanoid = target?.FindFirstChildOfClass("Humanoid");
				if (
					target &&
					target !== character &&
					humanoid &&
					humanoid.Health > 0 &&
					!damagedHumanoids.has(humanoid) &&
					canDamageModel(player, target)
				) {
					damagedHumanoids.add(humanoid);
					recordImpDamage(findImpFromHit(part), player);
					humanoid.TakeDamage(damage);
				}
			});
			task.wait(MELEE_HITBOX_SAMPLE_INTERVAL);
		}
	});
}

function attack(player: Player, weaponName: string, aimVector: Vector3): void {
	const selectedCharacter = player.GetAttribute("SelectedCharacter");
	if (!typeIs(selectedCharacter, "string")) {
		return;
	}

	const aimMagnitude = aimVector.Magnitude;
	if (aimMagnitude > 1_000_000 || aimMagnitude !== aimMagnitude) {
		return;
	}

	const loadout = findLoadout(selectedCharacter);
	const character = player.Character;
	if (!loadout || loadout.weapon !== weaponName || !character) {
		return;
	}

	const now = os.clock();
	if (loadout.weapon !== "Bow") {
		const nextAttack = nextAttackTime.get(player);
		if (nextAttack !== undefined && now < nextAttack) {
			return;
		}
		nextAttackTime.set(player, now + loadout.cooldown);
	}

	if (loadout.weapon === "Fists" || loadout.weapon === "Sword") {
		const root = character.FindFirstChild("HumanoidRootPart", true);
		if (!root?.IsA("BasePart")) {
			return;
		}
		performMeleeAttack(player, character, root, loadout.damage, loadout.range, selectedCharacter);
		return;
	}

	if (loadout.weapon === "Bow") {
		const chest = getArrowChest(character);
		if (!chest) {
			warn(`Cannot fire Rain's arrow because ${character.Name} has no chest part.`);
			return;
		}

		const directionFromChest = aimVector.sub(chest.Position);
		const directionMagnitude = directionFromChest.Magnitude;
		if (
			directionMagnitude < 0.001 ||
			directionMagnitude > 1_000_000 ||
			directionMagnitude !== directionMagnitude
		) {
			return;
		}

		const direction = directionFromChest.Unit;
		const arrowRadius = arrowTemplate ? arrowTemplate.GetExtentsSize().Magnitude / 2 : 0;
		const spawnOffset = chest.Size.Magnitude / 2 + arrowRadius + 0.1;
		const origin = chest.Position.add(direction.mul(spawnOffset));
		fireArrow(player, character, origin, direction, loadout.damage);
		return;
	}

	const originFrame = getAttackOrigin(character);
	if (!originFrame) {
		return;
	}

	const origin = originFrame.Position;
	if (aimMagnitude < 0.001) {
		return;
	}
	const direction = aimVector.Unit;

	const raycastParams = new RaycastParams();
	raycastParams.FilterType = Enum.RaycastFilterType.Exclude;
	raycastParams.FilterDescendantsInstances = [character];

	const result = Workspace.Raycast(origin, direction.mul(loadout.range), raycastParams);
	if (!result) {
		return;
	}

	const target = result.Instance.FindFirstAncestorOfClass("Model");
	if (!target || target === character) {
		return;
	}

	const humanoid = target.FindFirstChildOfClass("Humanoid");
	if (humanoid && humanoid.Health > 0 && canDamageModel(player, target)) {
		recordImpDamage(findImpFromHit(result.Instance), player);
		humanoid.TakeDamage(loadout.damage);
	}
}

selectionEvent.OnServerEvent.Connect((player, characterName) => {
	if (!typeIs(characterName, "string") || !findLoadout(characterName)) {
		warn(`Rejected invalid character selection from player ${player.UserId}.`);
		return;
	}

	player.SetAttribute("SelectedCharacter", characterName);
	const currentCharacter = player.Character;
	if (currentCharacter) {
		const rigCharacter = findRigCharacter(characterName);
		if (rigCharacter) {
			replaceWithTestRig(player, currentCharacter, rigCharacter);
		} else if (isManagedRig(currentCharacter)) {
			restorePlayerAvatar(player, currentCharacter);
		}
	}
	removePlayerWeaponTools(player);
});

abilityEvent.OnServerEvent.Connect((player, weaponName, aimVector) => {
	if (!typeIs(weaponName, "string") || !typeIs(aimVector, "Vector3")) {
		return;
	}

	attack(player, weaponName, aimVector);
});

sprintEvent.OnServerEvent.Connect((player, isSprinting) => {
	if (!typeIs(isSprinting, "boolean")) {
		return;
	}

	const character = player.Character;
	const selectedCharacter = player.GetAttribute("SelectedCharacter");
	const rigCharacter = typeIs(selectedCharacter, "string")
		? findRigCharacter(selectedCharacter)
		: undefined;
	if (!character || !rigCharacter || character.GetAttribute("TestRigAssetId") !== RIG_CHARACTERS[rigCharacter].assetId) {
		return;
	}

	const humanoid = character.FindFirstChildOfClass("Humanoid");
	if (humanoid) {
		humanoid.WalkSpeed = isSprinting ? TEST_RIG_SPRINT_SPEED : TEST_RIG_WALK_SPEED;
	}
});

Players.PlayerAdded.Connect((player) => {
	const teleportData = player.GetJoinData().TeleportData;
	if (typeIs(teleportData, "string") && findLoadout(teleportData)) {
		player.SetAttribute("SelectedCharacter", teleportData);
	}

	player.CharacterAdded.Connect((character) => {
		task.defer(() => {
			if (player.Character !== character) {
				return;
			}

			if (isManagedRig(character)) {
				const root = character.FindFirstChild("HumanoidRootPart", true);
				if (root?.IsA("BasePart")) {
					root.Anchored = false;
					root.CanCollide = true;
					root.CollisionGroup = "Default";
				}
				configureTestRigMovement(character);
			}

			const selectedCharacter = player.GetAttribute("SelectedCharacter");
			const rigCharacter = typeIs(selectedCharacter, "string")
				? findRigCharacter(selectedCharacter)
				: undefined;
			if (rigCharacter) {
				replaceWithTestRig(player, character, rigCharacter);
			}
			removePlayerWeaponTools(player);
		});
	});
});

Players.PlayerRemoving.Connect((player) => {
	nextAttackTime.delete(player);
	const originalCharacter = originalCharacters.get(player);
	if (originalCharacter) {
		originalCharacter.Destroy();
		originalCharacters.delete(player);
	}
});
