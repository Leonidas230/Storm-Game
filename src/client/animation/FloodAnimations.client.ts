/**
 * Client script registering the Flood character rig and its animation asset IDs with the shared animation controller.
 */
import { configureCharacterAnimations } from "./CharacterAnimationController";

configureCharacterAnimations({
	characterName: "Flood",
	rigAssetId: 116034060175659,
	idle: "rbxassetid://86401936157217",
	walk: "rbxassetid://130001828696595",
	run: "rbxassetid://107035105054208",
	jump: "rbxassetid://72351633108358",
	fall: "rbxassetid://83344063770747",
	hit: "rbxassetid://84875243422027",
	flight: {
		idle: "rbxassetid://99299008474090",
		forward: "rbxassetid://129357378212454",
		backward: "rbxassetid://115335026279337",
		left: "rbxassetid://121941638005696",
		right: "rbxassetid://88067842903619",
		attack: "rbxassetid://118180389483978",
		dive: "rbxassetid://96039797178625",
	},
	attacks: [
		"rbxassetid://117804197292864",
		"rbxassetid://108428203104305",
		"rbxassetid://107930608960516",
	],
});
