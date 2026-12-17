/**
 * Defines the shared emote catalog used by the client emote wheel and server emote song handler.
 */

/** Metadata for a playable emote, pairing its name with animation and audio asset IDs. */
export interface EmoteDefinition {
	name: string;
	animationId: string;
	songId: string;
}

export const EMOTES: EmoteDefinition[] = [
	{ name: "Yes baby", animationId: "117600868657342", songId: "72362779212160" },
	{ name: "Storm's coming", animationId: "72396792166440", songId: "117127884817997" },
	{ name: "Call me", animationId: "76575985964113", songId: "108589612353521" },
	{ name: "Sympathy", animationId: "103956815945048", songId: "110994744670554" },
	{ name: "Apple", animationId: "131397353080204", songId: "97331783011140" },
	{ name: "Chunk", animationId: "121446582147062", songId: "83065477269351" },
	{ name: "Extermination", animationId: "115324172288032", songId: "72895506032536" },
	{ name: "365", animationId: "111943120759645", songId: "78014276156200" },
];
