/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import ms from 'ms';
import * as mfm from 'mfm-js';
import { In, type Repository } from 'typeorm';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { GetterService } from '@/server/api/GetterService.js';
import { NoteEntityService } from '@/core/entities/NoteEntityService.js';
import { NoteCreateService } from '@/core/NoteCreateService.js';
import { GlobalEventService } from '@/core/GlobalEventService.js';
import { HashtagService } from '@/core/HashtagService.js';
import { ApRendererService } from '@/core/activitypub/ApRendererService.js';
import { ApDeliverManagerService } from '@/core/activitypub/ApDeliverManagerService.js';
import { UserEntityService } from '@/core/entities/UserEntityService.js';
import { RelayService } from '@/core/RelayService.js';
import { ApiLoggerService } from '@/server/api/ApiLoggerService.js';
import { UtilityService } from '@/core/UtilityService.js';
import { RoleService } from '@/core/RoleService.js';
import { lockNoteChannels, refreshNoteChannelStats } from '@/misc/note-channel-stats.js';
import { channelMembershipRequired, getParticipatingChannelIds } from '@/misc/channel-membership.js';
import { MiChannel } from '@/models/Channel.js';
import { MiPoll } from '@/models/Poll.js';
import { extractCustomEmojisFromMfm } from '@/misc/extract-custom-emojis-from-mfm.js';
import { extractHashtags } from '@/misc/extract-hashtags.js';
import { extractUrlsForKeyWordCheck } from '@/misc/extract-urls-for-keyword-check.js';
import { normalizeTag } from '@/misc/normalize-tag.js';
import { isQuote, isRenote } from '@/misc/is-renote.js';
import { DB_MAX_NOTE_TEXT_LENGTH } from '@/const.js';
import { CONTENT_LIMITS } from 'misskey-js';
import { contentTooLongError, isContentTooLong } from '@/misc/content-limits.js';
import { commentPolicyParams, invalidCommentSettingsError, resolveCommentSettings, type CommentSettings } from '@/misc/comment-policy.js';
import { DI } from '@/di-symbols.js';
import type { DriveFilesRepository, NotesRepository, PollsRepository, UsersRepository } from '@/models/_.js';
import { MiNote } from '@/models/Note.js';
import type { MiLocalUser } from '@/models/User.js';
import type { MiMeta } from '@/models/Meta.js';
import { ApiError } from '../../error.js';

export const meta = {
	tags: ['notes'],
	requireCredential: true,
	kind: 'write:notes',
	prohibitMoved: true,
	limit: {
		duration: ms('1hour'),
		max: 300,
	},
	errors: {
		invalidCommentSettings: { ...invalidCommentSettingsError, id: '7ff2b501-8f97-420d-abc1-cba94387803a' },
		channelMembershipRequired: { ...channelMembershipRequired, id: '914f0dd8-613b-4ba2-9144-a17e087ce6c0' },
		contentTooLong: { ...contentTooLongError, id: '9cb367b8-8b88-496d-b47e-bf097ec0eaff' },
		noSuchNote: {
			message: 'No such note.',
			code: 'NO_SUCH_NOTE',
			id: 'd9b4369d-cbb1-4da2-8b02-3728fd99d3a5',
		},
		accessDenied: {
			message: 'Only your local notes with original content can be edited.',
			code: 'ACCESS_DENIED',
			id: '568dfab3-54bb-4b20-8c35-0b943b274acf',
		},
		containsProhibitedWords: {
			message: 'Cannot update because it contains prohibited words.',
			code: 'CONTAINS_PROHIBITED_WORDS',
			id: '82d5f473-77a0-4cd0-af6b-6d82a6e6f6ec',
		},
		editConflict: {
			message: 'The note has changed or been deleted. Refresh it before editing again.',
			code: 'EDIT_CONFLICT',
			id: 'eed00a41-d651-43a7-91c2-364163e0f321',
		},
		containsSensitiveWords: {
			message: 'This edit contains words that cannot be published with the note\'s current visibility.',
			code: 'CONTAINS_SENSITIVE_WORDS',
			id: '24bf05cc-502e-427c-9c1d-eccd54d64d4c',
		},
		noSuchFile: {
			message: 'An attachment is unavailable or is not owned by you.',
			code: 'NO_SUCH_FILE',
			id: 'dac37425-7978-4d36-917e-7a1fe39c6fdf',
		},
		emptyNote: {
			message: 'A note must contain text, an attachment or a poll.',
			code: 'EMPTY_NOTE',
			id: '908315e5-a660-4f72-84af-c88d47477703',
		},
		emptyUpdate: {
			message: 'At least one editable field is required.',
			code: 'EMPTY_UPDATE',
			id: '496ca244-8435-4f8b-bb51-ee09ce218c47',
		},
		noSuchChannel: {
			message: 'No such active channel.',
			code: 'NO_SUCH_CHANNEL',
			id: '60b0a51f-c6af-46df-9f9b-2a449a64fda2',
		},
		cannotUpdateChannel: {
			message: 'Only public or home original posts can change their channel.',
			code: 'CANNOT_UPDATE_CHANNEL',
			id: '904bf142-5e86-45ff-8be1-556e5ad5eabb',
		},
	},
	res: {
		type: 'object',
		optional: false,
		nullable: false,
		ref: 'Note',
	},
} as const;

const reactionAcceptanceSchema = {
	type: 'string', nullable: true,
	enum: [null, 'likeOnly', 'likeOnlyForRemote', 'nonSensitiveOnly', 'nonSensitiveOnlyForLocalLikeOnlyForRemote'],
} as const;
const fileIdsSchema = {
	type: 'array', uniqueItems: true, maxItems: 16,
	items: { type: 'string', format: 'misskey:id' },
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		noteId: { type: 'string', format: 'misskey:id' },
		text: {
			type: 'string',
			nullable: true,
			minLength: 1,
			maxLength: DB_MAX_NOTE_TEXT_LENGTH,
			pattern: '[^\\s]+',
		},
		fileIds: fileIdsSchema,
		...commentPolicyParams,
		channelId: { type: 'string', format: 'misskey:id', nullable: true },
		reactionAcceptance: reactionAcceptanceSchema,
		expected: {
			type: 'object',
			properties: {
				text: { type: 'string', nullable: true, maxLength: DB_MAX_NOTE_TEXT_LENGTH },
				fileIds: fileIdsSchema,
				...commentPolicyParams,
				channelId: { type: 'string', format: 'misskey:id', nullable: true },
				reactionAcceptance: reactionAcceptanceSchema,
			},
			required: ['text', 'fileIds'],
		},
	},
	required: ['noteId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.notesRepository)
		private notesRepository: NotesRepository,

		@Inject(DI.pollsRepository)
		private pollsRepository: PollsRepository,

		@Inject(DI.usersRepository)
		private usersRepository: UsersRepository,

		@Inject(DI.meta)
		private serverSettings: MiMeta,

		private getterService: GetterService,
		private noteCreateService: NoteCreateService,
		private noteEntityService: NoteEntityService,
		private globalEventService: GlobalEventService,
		private hashtagService: HashtagService,
		private apRendererService: ApRendererService,
		private apDeliverManagerService: ApDeliverManagerService,
		private userEntityService: UserEntityService,
		private relayService: RelayService,
		private apiLoggerService: ApiLoggerService,
		private utilityService: UtilityService,

		@Inject(DI.driveFilesRepository)
		private driveFilesRepository: DriveFilesRepository,
		private roleService: RoleService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const hasContentEdit = ps.text !== undefined || ps.fileIds !== undefined || ps.reactionAcceptance !== undefined || ps.channelId !== undefined;
			const hasSettings = ps.commentPolicy !== undefined || ps.commentMinFollowDays !== undefined;
			if (!hasContentEdit && !hasSettings) {
				throw new ApiError(meta.errors.emptyUpdate);
			}
			const note = await this.getterService.getNote(ps.noteId).catch(err => {
				if (err.id === '9725d0ce-ba28-4dde-95a7-2cbb2c15de24') throw new ApiError(meta.errors.noSuchNote);
				throw err;
			});

			if (note.userId !== me.id || note.userHost !== null || (isRenote(note) && !isQuote(note))) {
				throw new ApiError(meta.errors.accessDenied);
			}
			const settings = hasSettings ? resolveCommentSettings(ps, note) : null;
			if (hasSettings && (settings == null || note.replyId != null)) throw new ApiError(meta.errors.invalidCommentSettings);
			if (isContentTooLong(ps.text, note.replyId == null ? CONTENT_LIMITS.noteText : CONTENT_LIMITS.commentText, note.text)) {
				throw new ApiError(meta.errors.contentTooLong);
			}

			if (ps.expected != null && (
				ps.expected.text !== note.text ||
				JSON.stringify(ps.expected.fileIds) !== JSON.stringify(note.fileIds) ||
				(ps.expected.reactionAcceptance !== undefined && ps.expected.reactionAcceptance !== note.reactionAcceptance) ||
				(ps.expected.commentPolicy !== undefined && ps.expected.commentPolicy !== note.commentPolicy) ||
				(ps.expected.commentMinFollowDays !== undefined && ps.expected.commentMinFollowDays !== note.commentMinFollowDays) ||
				(ps.expected.channelId !== undefined && ps.expected.channelId !== note.channelId)
			)) throw new ApiError(meta.errors.editConflict);

			const channelId = ps.channelId === undefined ? note.channelId : ps.channelId;
			const channelChanged = channelId !== note.channelId;
			if (channelChanged && (!['public', 'home'].includes(note.visibility) || note.replyId != null || note.renoteId != null)) {
				throw new ApiError(meta.errors.cannotUpdateChannel);
			}
			if (channelChanged && channelId == null && note.visibility === 'public' && !(await this.roleService.getUserPolicies(me.id)).canPublicNote) {
				throw new ApiError(meta.errors.cannotUpdateChannel);
			}

			const text = ps.text === undefined ? note.text : ps.text?.trim() || null;
			const fileIds = ps.fileIds ?? note.fileIds;
			const values: Partial<Pick<MiNote, 'text' | 'tags' | 'emojis' | 'fileIds' | 'attachedFileTypes' | 'reactionAcceptance' | 'channelId' | 'localOnly' | keyof CommentSettings>> = { ...settings };
			if (hasContentEdit) {
				if (text == null && fileIds.length === 0 && !note.hasPoll && !note.hasRedPacket) {
					throw new ApiError(meta.errors.emptyNote);
				}
				if (this.noteCreateService.checkProhibitedWordsContain({ text })) {
					throw new ApiError(meta.errors.containsProhibitedWords);
				}
				const sensitiveWordsTarget = text ?? '';
				if (note.visibility === 'public' && channelId == null && this.serverSettings.sensitiveWords.length > 0 && this.utilityService.isKeyWordIncluded([sensitiveWordsTarget, ...extractUrlsForKeyWordCheck(sensitiveWordsTarget)].join('\n'), this.serverSettings.sensitiveWords)) {
					throw new ApiError(meta.errors.containsSensitiveWords);
				}

				const poll = note.hasPoll ? await this.pollsRepository.findOneByOrFail({ noteId: note.id }) : null;
				const tokens = mfm.parse(text ?? '').concat(poll?.choices.flatMap(choice => mfm.parse(choice)) ?? []);
				values.text = text;
				values.tags = extractHashtags(tokens).filter(tag => Array.from(tag).length <= 128).slice(0, 32).map(normalizeTag);
				values.emojis = extractCustomEmojisFromMfm(tokens);
			}
			if (ps.reactionAcceptance !== undefined) values.reactionAcceptance = ps.reactionAcceptance;
			if (channelChanged) {
				values.channelId = channelId;
			}
			if (ps.fileIds !== undefined) {
				const files = fileIds.length > 0 ? await this.driveFilesRepository.findBy({ id: In(fileIds) }) : [];
				const byId = new Map(files.map(file => [file.id, file]));
				if (fileIds.some(id => {
					const file = byId.get(id);
					return file == null || (file.userId !== me.id && !note.fileIds.includes(id));
				})) throw new ApiError(meta.errors.noSuchFile);
				values.fileIds = fileIds;
				values.attachedFileTypes = fileIds.map(id => byId.get(id)!.type);
			}

			// 校验编辑前快照，防止覆盖并发修改或删除。
			const editedAt = new Date().toISOString();
			const save = async (repository: Repository<MiNote>) => {
				const query = repository.createQueryBuilder().update().set(values)
					.where('"id" = :id AND "userId" = :userId AND "userHost" IS NULL', {
						id: note.id,
						userId: me.id,
					})
					.andWhere('"text" IS NOT DISTINCT FROM :previousText AND "threadId" IS NOT DISTINCT FROM :previousThreadId AND "fileIds" = :previousFileIds AND "reactionAcceptance" IS NOT DISTINCT FROM :previousReactionAcceptance AND "channelId" IS NOT DISTINCT FROM :previousChannelId AND "visibility" = :previousVisibility AND "localOnly" = :previousLocalOnly', {
						previousText: note.text,
						previousThreadId: note.threadId,
						previousFileIds: note.fileIds,
						previousReactionAcceptance: note.reactionAcceptance,
						previousChannelId: note.channelId,
						previousVisibility: note.visibility,
						previousLocalOnly: note.localOnly,
					});
				if (settings != null) query.andWhere('"commentPolicy" = :previousPolicy AND "commentMinFollowDays" = :previousDays', {
					previousPolicy: note.commentPolicy, previousDays: note.commentMinFollowDays,
				});
				return query.returning('*').execute();
			};
			const result = hasContentEdit && (channelChanged || channelId != null) ? await this.notesRepository.manager.transaction(async transaction => {
				// Same note → author → channel lock order as creation/deletion.
				await transaction.query('SELECT id FROM note WHERE id = $1 FOR UPDATE', [note.id]);
				await transaction.query('SELECT id FROM "user" WHERE id = $1 FOR UPDATE', [note.userId]);
				const channelIds = await lockNoteChannels(transaction, [note.channelId, channelId]);
				const channels = await transaction.findBy(MiChannel, { id: In(channelIds) });
				if (channels.length !== channelIds.length || (channelChanged && channels.some(channel => channel.id === channelId && channel.isArchived))) throw new ApiError(meta.errors.noSuchChannel);
				const permitted = await getParticipatingChannelIds(transaction, channels, me.id);
				if (channelIds.some(id => !permitted.has(id))) throw new ApiError(meta.errors.channelMembershipRequired);
				if (channels.some(channel => channel.id === channelId && channel.listingType !== 'free')) values.localOnly = true;
				const saved = await save(transaction.getRepository(MiNote));
				if (saved.affected !== 1) throw new ApiError(meta.errors.editConflict);
				if (!channelChanged) return saved;
				if (note.hasPoll) await transaction.update(MiPoll, { noteId: note.id }, { channelId });
				await refreshNoteChannelStats(transaction, channelIds);
				// Serialize cache membership changes with channel edits of this note.
				await this.noteCreateService.updateChannelTimelines(note, this.notesRepository.create(saved.raw[0] as MiNote), transaction).catch(err => {
					this.apiLoggerService.logger.error('Failed to update edited note channel timelines', { noteId: note.id, err });
				});
				return saved;
			}) : await save(this.notesRepository);
			if (result.affected !== 1) throw new ApiError(meta.errors.editConflict);

			const updated = this.notesRepository.create(result.raw[0] as MiNote);
			if (channelChanged) {
				// Do not lock other authors' quotes while holding channel locks (deletion locks them in the opposite order).
				await this.notesRepository.query('UPDATE note SET "renoteChannelId" = (SELECT "channelId" FROM note WHERE id = $1) WHERE "renoteId" = $1', [note.id]).catch(err => {
					this.apiLoggerService.logger.error('Failed to refresh edited note references', { noteId: note.id, err });
				});
			} else if ((note.fileIds.length > 0) !== (updated.fileIds.length > 0)) {
				await this.noteCreateService.updateMediaTimelines(updated).catch(err => {
					this.apiLoggerService.logger.error('Failed to update edited note media timelines', { noteId: note.id, err });
				});
			}
			const packed = await this.noteEntityService.pack(updated, me, { detail: true });
			this.globalEventService.publishNoteStream(updated, 'updated', {
				text: updated.text, tags: updated.tags, emojis: packed.emojis,
				fileIds: updated.fileIds, files: packed.files, reactionAcceptance: updated.reactionAcceptance,
				...settings,
				channelId: updated.channelId, channel: packed.channel ?? null, visibility: updated.visibility, localOnly: updated.localOnly,
			});
			if (!hasContentEdit) return packed;

			// Side-effect failures must not make a successfully saved edit look unsaved.
			if (['public', 'home'].includes(updated.visibility)) {
				await this.hashtagService.updateHashtags(me, updated.tags.filter(tag => !note.tags.includes(tag))).catch(err => {
					this.apiLoggerService.logger.error('Failed to update edited note hashtags', { noteId: note.id, err });
				});
			}
			if (!updated.localOnly && await this.noteEntityService.canReadChannel(updated.channelId, null)) {
				await this.deliverUpdate(updated, me, editedAt).catch(err => {
					this.apiLoggerService.logger.error('Failed to deliver edited note', { noteId: note.id, err });
				});
			}

			return packed;
		});
	}

	private async deliverUpdate(note: MiNote, me: MiLocalUser, editedAt: string): Promise<void> {
		const object = { ...await this.apRendererService.renderNote(note, false), updated: editedAt };
		const update = this.apRendererService.renderUpdate(object, me);
		const activity = this.apRendererService.addContext({
			...update,
			id: `${update.id}/${randomUUID()}`,
			to: object.to,
			cc: object.cc,
		});
		const dm = this.apDeliverManagerService.createDeliverManager(me, activity);
		const recipientIds = Array.from(new Set([...note.mentions, note.replyUserId, note.renoteUserId].filter(id => id != null)));
		const recipients = recipientIds.length > 0 ? await this.usersRepository.findBy({ id: In(recipientIds) }) : [];
		for (const recipient of recipients) {
			if (this.userEntityService.isRemoteUser(recipient)) dm.addDirectRecipe(recipient);
		}
		if (['public', 'home', 'followers'].includes(note.visibility)) dm.addFollowersRecipe();
		await dm.execute();
		if (note.visibility === 'public') await this.relayService.deliverToRelays(me, activity);
	}
}
