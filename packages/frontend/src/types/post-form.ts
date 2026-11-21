/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import * as Misskey from 'misskey-js';
import type { PostComposerDraft } from '@/utility/post-composer-session.js';

export interface PostFormDialogController {
	restore: () => void;
	close: () => Promise<boolean>;
}

export interface PostFormProps {
	/** Restore only this tab's explicitly retained composer session. */
	resumeDraft?: PostComposerDraft;
	initialMinimized?: boolean;
	editingNote?: Misskey.entities.Note;
	reply?: Misskey.entities.Note | null;
	renote?: Misskey.entities.Note | null;
	channel?: {
		id: string;
		name: string;
		color: string;
		isSensitive: boolean;
		allowRenoteToExternal: boolean;
		userId: string | null;
	} | null;
	mention?: Misskey.entities.User;
	specified?: Misskey.entities.UserLite;
	initialText?: string;
	/** Initial body rows; omitted keeps the existing composer size. Content can grow beyond this. */
	initialRows?: number;
	maxTextLength?: number;
	initialHashtags?: string[];
	initialVisibility?: (typeof Misskey.noteVisibilities)[number];
	initialFiles?: Misskey.entities.DriveFile[];
	initialLocalOnly?: boolean;
	initialVisibleUsers?: Misskey.entities.UserLite[];
	initialNote?: Misskey.entities.Note;
	instant?: boolean;
};
