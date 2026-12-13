/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { EventEmitter } from 'eventemitter3';
import * as Misskey from 'misskey-js';
import { onBeforeUnmount } from 'vue';
import type { CommentSettings } from '@/types/comments.js';

export type NoteEditContent = Pick<Misskey.entities.Note, 'text'> & Partial<Pick<Misskey.entities.Note, 'emojis' | 'tags' | 'files' | 'fileIds' | 'reactionAcceptance' | 'channelId' | 'channel' | 'localOnly' | 'visibility'> & CommentSettings>;

type Events = {
	siteLoginRequired: () => void;
	announcementRead: (accountId: string, announcement: Misskey.entities.Announcement) => void;
	redPacketClaimed: (id: string) => void;
	userBlockingChanged: (userId: string, blocking: boolean) => void;
	userRelationshipChanged: (userId: string) => void;
	userRolesUpdated: (userId: string) => void;
	adminAccountUpdated: (userId: string, action: 'suspend' | 'unsuspend' | 'delete') => void;
	chatRoomUpdated: (room: Misskey.entities.ChatRoom) => void;
	chatRoomLeft: (roomId: string) => void;
	chatConversationStarted: (user: Misskey.entities.UserLite) => void;
	chatDraftUpdated: () => void;
	chatPinsUpdated: () => void;
	chatUnreadChanged: (state: { id: string; count: number; throughId: string | null }) => void;
	chatPoked: (message: Misskey.entities.ChatMessage) => void;
	clientNotification: (notification: Misskey.entities.Notification) => void;
	contentTipSent: (target: { targetType: 'note' | 'page'; targetId: string }) => void;
	notePosted: (note: Misskey.entities.Note) => void;
	flashDeleted: (flashId: string) => void;
	likesUpdated: (noteId: Misskey.entities.Note['id'], state: Misskey.entities.LikeState) => void;
	noteEdited: (noteId: string, content: NoteEditContent) => void;
	noteCommentRejected: (replyTargetId: string, rootId?: string) => void;
	noteDeleted: (
		noteId: Misskey.entities.Note['id'],
		replyId?: Misskey.entities.Note['replyId'],
		renoteId?: Misskey.entities.Note['renoteId'],
		deletedBy?: Misskey.entities.Note['deletedBy'],
	) => void;
	noteRemovedFromAntenna: (antennaId: Misskey.entities.Antenna['id'], noteId: Misskey.entities.Note['id']) => void;
	driveFileCreated: (file: Misskey.entities.DriveFile) => void;
	driveFilesUpdated: (files: Misskey.entities.DriveFile[]) => void;
	driveFilesDeleted: (files: Misskey.entities.DriveFile[]) => void;
	driveFoldersUpdated: (folders: Misskey.entities.DriveFolder[]) => void;
	driveFoldersDeleted: (folders: Misskey.entities.DriveFolder[]) => void;
};

export const globalEvents = new EventEmitter<Events>();

export function useGlobalEvent<T extends keyof Events>(
	event: T,
	callback: EventEmitter.EventListener<Events, T>,
): void {
	globalEvents.on(event, callback);
	onBeforeUnmount(() => {
		globalEvents.off(event, callback);
	});
}
