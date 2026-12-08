/**
 * Defines the shared emoji catalog used by both the client emoji wheel and server reaction handler.
 */

/** Metadata for a selectable emoji reaction and its image asset ID. */
export interface EmojiDefinition {
	name: string;
	image: string;
}

export const EMOJIS: EmojiDefinition[] = [
	{ name: "Emoji1", image: "rbxassetid://124329833805989" },
	{ name: "Emoji2", image: "rbxassetid://135938466173332" },
	{ name: "Emoji3", image: "rbxassetid://106689673886679" },
	{ name: "Emoji4", image: "rbxassetid://120323657439454" },
	{ name: "Emoji5", image: "rbxassetid://95372371902743" },
	{ name: "Emoji6", image: "rbxassetid://98815962795550" },
	{ name: "Emoji7", image: "rbxassetid://73017436656328" },
	{ name: "Emoji8", image: "rbxassetid://87069440825025" },
];
