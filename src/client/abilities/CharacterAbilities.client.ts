/**
 * Client script handling left-click ability activation, triggering local attack animations and firing UseCharacterAbility to the server.
 */
import { getPvpAreaPart } from "../../shared/pvp/PvpArea";

const player = game.GetService("Players").LocalPlayer;
const replicatedStorage = game.GetService("ReplicatedStorage");
const UserInputService = game.GetService("UserInputService");
const abilityEvent = replicatedStorage.WaitForChild("UseCharacterAbility") as RemoteEvent;

const Workspace = game.GetService("Workspace");
const BOW_AIM_RAY_LENGTH = 100_000;

function playAttackAnimation(character: Model): void {
	const selectedCharacter = player.GetAttribute("SelectedCharacter");
	if (selectedCharacter === "Rage" || selectedCharacter === "Flood" || selectedCharacter === "Rain") {
		const request = character.GetAttribute("AttackAnimationRequest");
		const nextRequest = typeIs(request, "number") ? request + 1 : 1;
		character.SetAttribute("AttackAnimationRequest", nextRequest);
	}
}

function useAbility(weaponName: string): void {
	const camera = Workspace.CurrentCamera;
	if (!camera) {
		warn("Cannot use the character ability because the camera is unavailable.");
		return;
	}

	if (weaponName === "Bow") {
		const mouseLocation = UserInputService.GetMouseLocation();
		const mouseRay = camera.ScreenPointToRay(mouseLocation.X, mouseLocation.Y);
		const raycastParams = new RaycastParams();
		raycastParams.FilterType = Enum.RaycastFilterType.Exclude;
		const filterInstances: Instance[] = player.Character ? [player.Character] : [];
		const pvpArea = getPvpAreaPart();
		if (pvpArea && !pvpArea.CanCollide) {
			filterInstances.push(pvpArea);
		}
		raycastParams.FilterDescendantsInstances = filterInstances;
		const result = Workspace.Raycast(
			mouseRay.Origin,
			mouseRay.Direction.mul(BOW_AIM_RAY_LENGTH),
			raycastParams,
		);
		const aimTarget = result
			? result.Position
			: mouseRay.Origin.add(mouseRay.Direction.mul(BOW_AIM_RAY_LENGTH));
		abilityEvent.FireServer(weaponName, aimTarget);
		return;
	}

	abilityEvent.FireServer(weaponName, camera.CFrame.LookVector);
}

function getSelectedWeaponName(): string | undefined {
	const selectedCharacter = player.GetAttribute("SelectedCharacter");
	if (selectedCharacter === "Rage") {
		return "Fists";
	}
	if (selectedCharacter === "Flood") {
		return "Sword";
	}
	if (selectedCharacter === "Rain") {
		return "Bow";
	}
}

UserInputService.InputBegan.Connect((input, gameProcessedEvent) => {
	const weaponName = getSelectedWeaponName();
	if (!weaponName) {
		return;
	}

	if (gameProcessedEvent || input.UserInputType !== Enum.UserInputType.MouseButton1) {
		return;
	}

	const character = player.Character;
	if (character) {
		playAttackAnimation(character);
	}
	useAbility(weaponName);
});

