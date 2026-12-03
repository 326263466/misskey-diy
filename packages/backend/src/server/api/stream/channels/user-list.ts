/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable, Scope } from '@nestjs/common';
import type { MiUserListMembership, UserListMembershipsRepository, UserListsRepository } from '@/models/_.js';
import type { Packed } from '@/misc/json-schema.js';
import type { GlobalEvents } from '@/core/GlobalEventService.js';
import { NoteEntityService } from '@/core/entities/NoteEntityService.js';
import { NoteStreamingHidingService } from '../NoteStreamingHidingService.js';
import { DI } from '@/di-symbols.js';
import { bindThis } from '@/decorators.js';
import { isRenotePacked, isQuotePacked } from '@/misc/is-renote.js';
import { isOrdinaryReply } from '@/misc/is-reply.js';
import type { JsonObject } from '@/misc/json-value.js';
import Channel, { type ChannelRequest } from '../channel.js';
import { REQUEST } from '@nestjs/core';

@Injectable({ scope: Scope.TRANSIENT })
export class UserListChannel extends Channel {
	public readonly chName = 'userList';
	public static shouldShare = false;
	public static requireCredential = false as const;
	private listId: string;
	private membershipsMap: Record<string, Pick<MiUserListMembership, 'withReplies'> | undefined> = {};
	private listUsersFetchCount = 0;
	private inactive = false;
	private retryTimer?: ReturnType<typeof setTimeout>;
	private withFiles: boolean;
	private withRenotes: boolean;

	constructor(
		@Inject(DI.userListsRepository)
		private userListsRepository: UserListsRepository,

		@Inject(DI.userListMembershipsRepository)
		private userListMembershipsRepository: UserListMembershipsRepository,

		@Inject(REQUEST)
		request: ChannelRequest,

		private noteEntityService: NoteEntityService,
		private noteStreamingHidingService: NoteStreamingHidingService,
	) {
		super(request);
	}

	@bindThis
	public async init(params: JsonObject): Promise<boolean> {
		if (typeof params.listId !== 'string' || this.user == null) return false;
		this.listId = params.listId;
		this.withFiles = !!(params.withFiles ?? false);
		this.withRenotes = !!(params.withRenotes ?? true);

		// Check existence and owner
		const listExist = await this.userListsRepository.exists({
			where: {
				id: this.listId,
				userId: this.user.id,
			},
		});
		if (!listExist || this.inactive) return false;

		// Subscribe stream
		this.subscriber.on(`userListStream:${this.listId}`, this.onListEvent);

		this.subscriber.on('notesStream', this.onNote);

		// 初回。以降はイベントを受けたときだけ読み直す
		await this.updateListUsers();

		return !this.inactive;
	}

	@bindThis
	private onListEvent(data: GlobalEvents['userList']['payload']) {
		if (data.type === 'internalListDeleted') {
			// リストが削除されたら、以降のノートを配信しない
			this.dispose();
			return;
		}

		// 所属の読み直しは、メンバーシップの変更時に必ず発行される internalMembershipUpdated だけをきっかけにする
		if (data.type === 'internalMembershipUpdated') {
			delete this.membershipsMap[data.body.userId];
			void this.updateListUsers();
			return;
		}

		// クライアントに転送するのはメンバーの追加・削除のみ
		if (data.type === 'userAdded' || data.type === 'userRemoved') {
			this.send(data);
		}
	}

	@bindThis
	private async updateListUsers(retryDelay = 1000) {
		if (this.inactive) return;
		clearTimeout(this.retryTimer);
		const fetchCount = ++this.listUsersFetchCount;

		let memberships: Pick<MiUserListMembership, 'userId' | 'withReplies'>[];
		try {
			const runner = this.userListMembershipsRepository.manager.connection.createQueryRunner('master');
			try {
				memberships = await this.userListMembershipsRepository.createQueryBuilder('membership', runner)
					.select(['membership.userId', 'membership.withReplies'])
					.where({ userListId: this.listId })
					.getMany();
			} finally {
				await runner.release();
			}
		} catch {
			if (fetchCount === this.listUsersFetchCount) {
				this.retryTimer = setTimeout(() => void this.updateListUsers(Math.min(retryDelay * 2, 30000)), retryDelay);
			}
			return;
		}

		// 読み込み中に次の読み込みが始まっていれば古い結果は使わない
		if (fetchCount !== this.listUsersFetchCount) return;

		const membershipsMap: Record<string, Pick<MiUserListMembership, 'withReplies'> | undefined> = {};
		for (const membership of memberships) {
			membershipsMap[membership.userId] = {
				withReplies: membership.withReplies,
			};
		}
		this.membershipsMap = membershipsMap;
	}

	@bindThis
	private async onNote(note: Packed<'Note'>) {
		const ordinaryReply = isOrdinaryReply(note);
		if (!this.includesAuthor(note.userId, ordinaryReply)) return;

		// チャンネル投稿は無視する
		if (note.channelId) return;

		if (this.withFiles && (note.fileIds == null || note.fileIds.length === 0)) return;

		if (!this.isNoteVisibleForMe(note)) return;
		if (note.reply && !this.isNoteVisibleForMe(note.reply)) return;

		if (isRenotePacked(note) && !isQuotePacked(note) && !this.withRenotes) return;

		if (this.isNoteMutedOrBlocked(note)) return;

		const filtered = await this.noteStreamingHidingService.filter(note, this.user?.id ?? null);
		if (!filtered) return;
		// eslint-disable-next-line no-param-reassign -- これ以降元の Note オブジェクトは見てはいけないので、いっそ再代入した方が安全
		note = filtered;

		const packed = await this.noteEntityService.withMyRenoteReaction(note, this.user?.id ?? null);

		if (!this.includesAuthor(note.userId, ordinaryReply)) return;

		this.send('note', packed);
	}

	private includesAuthor(userId: string, ordinaryReply: boolean) {
		return Object.hasOwn(this.membershipsMap, userId) && (!ordinaryReply || this.membershipsMap[userId]?.withReplies);
	}

	@bindThis
	public dispose() {
		this.inactive = true;
		this.listUsersFetchCount++;
		this.membershipsMap = {};
		clearTimeout(this.retryTimer);
		this.subscriber.off(`userListStream:${this.listId}`, this.onListEvent);
		this.subscriber.off('notesStream', this.onNote);
	}
}
