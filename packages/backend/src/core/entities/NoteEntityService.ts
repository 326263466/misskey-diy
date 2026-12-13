/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { EntityNotFoundError, In } from 'typeorm';
import { ModuleRef } from '@nestjs/core';
import { DI } from '@/di-symbols.js';
import type { Packed } from '@/misc/json-schema.js';
import { awaitAll } from '@/misc/prelude/await-all.js';
import type { MiUser } from '@/models/User.js';
import type { MiNote } from '@/models/Note.js';
import type { UsersRepository, NotesRepository, FollowingsRepository, PollsRepository, PollVotesRepository, NoteReactionsRepository, NoteFavoritesRepository, ChannelsRepository, MiMeta } from '@/models/_.js';
import { bindThis } from '@/decorators.js';
import { DebounceLoader } from '@/misc/loader.js';
import { IdService } from '@/core/IdService.js';
import { shouldHideNoteByTime } from '@/misc/should-hide-note-by-time.js';
import { isDeletedReply, isOrdinaryReply } from '@/misc/is-reply.js';
import { countNoteComments, getNoteReplyAncestors } from '@/misc/note-comments.js';
import { canCommentOnContent } from '@/misc/comment-policy.js';
import { readableChannels } from '@/misc/channel-membership.js';
import { isQuotePacked, isRenotePacked } from '@/misc/is-renote.js';
import { ReactionsBufferingService } from '@/core/ReactionsBufferingService.js';
import { CacheService } from '@/core/CacheService.js';
import type { OnModuleInit } from '@nestjs/common';
import type { CustomEmojiService } from '../CustomEmojiService.js';
import type { ReactionService } from '../ReactionService.js';
import type { UserEntityService } from './UserEntityService.js';
import type { DriveFileEntityService } from './DriveFileEntityService.js';
import type { NoteLikeService } from '../NoteLikeService.js';
import type { RedPacketService } from '../RedPacketService.js';
import type { QueryService } from '../QueryService.js';

type NoteVisibilityData = Pick<Packed<'Note'>, 'id' | 'createdAt' | 'user' | 'userId' | 'visibility' | 'visibleUserIds' | 'mentions' | 'channelId'> & { reply?: { userId: string } | null };
type NoteFavoriteState = { favoritesCount: number; isFavorited: boolean };

// is-renote.tsとよしなにリンク
function isPureRenote(note: MiNote): note is MiNote & { renoteId: MiNote['id']; renote: MiNote } {
	return (
		note.renote != null &&
		note.reply == null &&
		note.text == null &&
		(note.fileIds == null || note.fileIds.length === 0) &&
		!note.hasPoll &&
		!note.hasRedPacket
	);
}

function getReactionNoteIds(notes: MiNote[]): Set<string> {
	const reactionNoteIds = new Set<string>();
	for (const note of notes) {
		if (isPureRenote(note)) {
			reactionNoteIds.add(note.id);
			reactionNoteIds.add(note.renoteId);
		} else {
			reactionNoteIds.add(note.id);
		}
	}
	return reactionNoteIds;
}

// reactions 存为 jsonb，键顺序不可靠；按每种回应首次出现的时间重排。
function orderReactions(reactions: MiNote['reactions'], order: string[] | undefined): MiNote['reactions'] {
	if (order == null || order.length === 0) return reactions;
	const ordered: MiNote['reactions'] = {};
	for (const reaction of order) {
		if (reaction in reactions) ordered[reaction] = reactions[reaction];
	}
	for (const [reaction, count] of Object.entries(reactions)) {
		if (!(reaction in ordered)) ordered[reaction] = count;
	}
	return ordered;
}

async function nullIfEntityNotFound<T>(promise: Promise<T>): Promise<T | null> {
	try {
		return await promise;
	} catch (err) {
		if (err instanceof EntityNotFoundError) {
			return null;
		}
		throw err;
	}
}

@Injectable()
export class NoteEntityService implements OnModuleInit {
	private userEntityService: UserEntityService;
	private driveFileEntityService: DriveFileEntityService;
	private customEmojiService: CustomEmojiService;
	private reactionService: ReactionService;
	private reactionsBufferingService: ReactionsBufferingService;
	private idService: IdService;
	private cacheService: CacheService;
	private noteLikeService: NoteLikeService;
	private redPacketService: RedPacketService;
	private queryService: QueryService;
	private noteLoader = new DebounceLoader(this.findNoteOrFail);

	constructor(
		private moduleRef: ModuleRef,

		@Inject(DI.meta)
		private meta: MiMeta,

		@Inject(DI.usersRepository)
		private usersRepository: UsersRepository,

		@Inject(DI.notesRepository)
		private notesRepository: NotesRepository,

		@Inject(DI.followingsRepository)
		private followingsRepository: FollowingsRepository,

		@Inject(DI.pollsRepository)
		private pollsRepository: PollsRepository,

		@Inject(DI.pollVotesRepository)
		private pollVotesRepository: PollVotesRepository,

		@Inject(DI.noteReactionsRepository)
		private noteReactionsRepository: NoteReactionsRepository,

		@Inject(DI.noteFavoritesRepository)
		private noteFavoritesRepository: NoteFavoritesRepository,

		@Inject(DI.channelsRepository)
		private channelsRepository: ChannelsRepository,

		//private userEntityService: UserEntityService,
		//private driveFileEntityService: DriveFileEntityService,
		//private customEmojiService: CustomEmojiService,
		//private reactionService: ReactionService,
		//private reactionsBufferingService: ReactionsBufferingService,
		//private idService: IdService,
		//private cacheService: CacheService,
	) {
	}

	onModuleInit() {
		this.userEntityService = this.moduleRef.get('UserEntityService');
		this.driveFileEntityService = this.moduleRef.get('DriveFileEntityService');
		this.customEmojiService = this.moduleRef.get('CustomEmojiService');
		this.reactionService = this.moduleRef.get('ReactionService');
		this.reactionsBufferingService = this.moduleRef.get('ReactionsBufferingService');
		this.idService = this.moduleRef.get('IdService');
		this.cacheService = this.moduleRef.get('CacheService');
		this.noteLikeService = this.moduleRef.get('NoteLikeService');
		this.redPacketService = this.moduleRef.get('RedPacketService');
		this.queryService = this.moduleRef.get('QueryService');
	}

	@bindThis
	private treatVisibility(packedNote: NoteVisibilityData): Packed<'Note'>['visibility'] {
		if (packedNote.visibility === 'public' || packedNote.visibility === 'home') {
			const followersOnlyBefore = packedNote.user.makeNotesFollowersOnlyBefore;
			if (shouldHideNoteByTime(followersOnlyBefore, packedNote.createdAt)) {
				packedNote.visibility = 'followers';
			}
		}
		return packedNote.visibility;
	}

	@bindThis
	public async canReadChannel(channelId: string | null | undefined, meId: string | null, known?: Map<string, boolean>): Promise<boolean> {
		if (channelId == null) return true;
		return known?.get(channelId) ?? (await readableChannels(this.channelsRepository.manager, [channelId], meId)).get(channelId) ?? false;
	}

	@bindThis
	public async shouldHideNote(packedNote: NoteVisibilityData, meId: MiUser['id'] | null, known?: Map<string, boolean>): Promise<boolean> {
		if (!await this.canReadChannel(packedNote.channelId, meId, known)) return true;
		if (meId === packedNote.userId) return false;
		if (meId != null && (await this.cacheService.getBlockedUserIds(meId)).has(packedNote.userId)) return true;
		// TODO: isVisibleForMe を使うようにしても良さそう(型違うけど)

		if (meId == null && this.meta.loginRequired) return true;

		if (packedNote.user.requireSigninToViewContents && meId == null) {
			return true;
		}

		const hiddenBefore = packedNote.user.makeNotesHiddenBefore;
		if (shouldHideNoteByTime(hiddenBefore, packedNote.createdAt)) {
			return true;
		}

		// visibility が specified かつ自分が指定されていなかったら非表示
		if (packedNote.visibility === 'specified') {
			if (meId == null) {
				return true;
			} else {
				// 指定されているかどうか
				const specified = packedNote.visibleUserIds!.some(id => meId === id);

				if (!specified) {
					return true;
				}
			}
		}

		// visibility が followers かつ自分が投稿者のフォロワーでなかったら非表示
		if (packedNote.visibility === 'followers') {
			if (meId == null) {
				return true;
			} else if (packedNote.reply && (meId === packedNote.reply.userId)) {
				// 自分の投稿に対するリプライ
				return false;
			} else if (packedNote.mentions && packedNote.mentions.some(id => meId === id)) {
				// 自分へのメンション
				return false;
			} else {
				// フォロワーかどうか
				const followings = await this.cacheService.userFollowingsCache.fetch(meId);
				if (!Object.hasOwn(followings, packedNote.userId)) {
					return true;
				}
			}
		}

		return false;
	}

	@bindThis
	public hideNote(packedNote: Packed<'Note'>): void {
		packedNote.visibleUserIds = undefined;
		packedNote.fileIds = [];
		packedNote.files = [];
		packedNote.text = null;
		packedNote.poll = undefined;
		packedNote.redPacket = undefined;
		packedNote.hasRedPacket = undefined;
		packedNote.hasPoll = undefined;
		packedNote.tags = undefined;
		packedNote.emojis = undefined;
		packedNote.mentions = undefined;
		packedNote.reactionAndUserPairCache = undefined;
		packedNote.reactionEmojis = {};
		packedNote.reactions = {};
		packedNote.reactionCount = 0;
		packedNote.myReactions = undefined;
		packedNote.isHidden = true;
		packedNote.commentPolicy = 'closed';
		packedNote.commentMinFollowDays = 0;
		packedNote.likeCount = 0;
		packedNote.isLiked = false;
		packedNote.likeUsers = [];
		packedNote.viewsCount = 0;
		packedNote.favoritesCount = 0;
		packedNote.isFavorited = false;
		packedNote.repliesCount = 0;
		// TODO: hiddenReason みたいなのを提供しても良さそう
	}

	@bindThis
	private async populatePoll(note: Pick<MiNote, 'id'>, meId: MiUser['id'] | null) {
		const poll = await this.pollsRepository.findOneByOrFail({ noteId: note.id });
		const choices = poll.choices.map(c => ({
			text: c,
			votes: poll.votes[poll.choices.indexOf(c)],
			isVoted: false,
		}));

		if (meId) {
			if (poll.multiple) {
				const votes = await this.pollVotesRepository.findBy({
					userId: meId,
					noteId: note.id,
				});

				const myChoices = votes.map(v => v.choice);
				for (const myChoice of myChoices) {
					choices[myChoice].isVoted = true;
				}
			} else {
				const vote = await this.pollVotesRepository.findOneBy({
					userId: meId,
					noteId: note.id,
				});

				if (vote) {
					choices[vote.choice].isVoted = true;
				}
			}
		}

		return {
			multiple: poll.multiple,
			expiresAt: poll.expiresAt?.toISOString() ?? null,
			choices,
		};
	}

	@bindThis
	public async withMyPollVotes(note: Packed<'Note'>, meId: MiUser['id'] | null): Promise<Packed<'Note'>> {
		const [poll, renote, reply] = await Promise.all([
			note.poll ? this.populatePoll(note, meId) : note.poll,
			note.renote ? this.withMyPollVotes(note.renote, meId) : note.renote,
			note.reply ? this.withMyPollVotes(note.reply, meId) : note.reply,
		]);

		if (poll === note.poll && renote === note.renote && reply === note.reply) return note;

		return { ...note, poll, renote, reply };
	}

	@bindThis
	public async populateMyReactions(note: { id: MiNote['id'] }, meId: MiUser['id'], hint?: { myReactions: Map<MiNote['id'], string[]> }): Promise<string[]> {
		const reactions = hint?.myReactions.get(note.id)
			?? (await this.noteReactionsRepository.find({ where: { userId: meId, noteId: note.id }, order: { id: 'ASC' } })).map(record => record.reaction);
		return [...new Set(reactions.map(reaction => this.reactionService.convertLegacyReaction(reaction)))];
	}

	@bindThis
	private async getReactionOrders(noteIds: MiNote['id'][]): Promise<Map<MiNote['id'], string[]>> {
		const orders = new Map<MiNote['id'], string[]>();
		if (noteIds.length === 0) return orders;

		const rows = await this.noteReactionsRepository.createQueryBuilder('reaction')
			.select('reaction.noteId', 'noteId')
			.addSelect('reaction.reaction', 'reaction')
			.addSelect('MIN(reaction.id)', 'firstId')
			.where('reaction.noteId IN (:...noteIds)', { noteIds })
			.groupBy('reaction.noteId')
			.addGroupBy('reaction.reaction')
			.getRawMany<{ noteId: string; reaction: string; firstId: string }>();
		// id 按时间生成，可直接比较字符串。
		rows.sort((a, b) => a.firstId < b.firstId ? -1 : a.firstId > b.firstId ? 1 : 0);
		for (const row of rows) {
			const order = orders.get(row.noteId) ?? [];
			const reaction = this.reactionService.convertLegacyReaction(row.reaction);
			if (!order.includes(reaction)) order.push(reaction);
			orders.set(row.noteId, order);
		}
		return orders;
	}

	@bindThis
	private async getFavoriteStates(noteIds: MiNote['id'][], meId: MiUser['id'] | null): Promise<Map<MiNote['id'], NoteFavoriteState>> {
		const states = new Map(noteIds.map(id => [id, { favoritesCount: 0, isFavorited: false }]));
		if (noteIds.length === 0) return states;

		const rows = await this.noteFavoritesRepository.createQueryBuilder('favorite')
			.select('favorite.noteId', 'noteId')
			.addSelect('COUNT(*)', 'count')
			.addSelect(meId == null ? 'FALSE' : 'BOOL_OR(favorite.userId = :meId)', 'isFavorited')
			.where('favorite.noteId IN (:...noteIds)', { noteIds, meId })
			.groupBy('favorite.noteId')
			.getRawMany<{ noteId: string; count: string; isFavorited: boolean }>();
		for (const row of rows) {
			states.set(row.noteId, { favoritesCount: Number(row.count), isFavorited: row.isFavorited });
		}
		return states;
	}

	@bindThis
	public async isContentVisible(note: MiNote, me?: { id: MiUser['id'] } | null, author?: Packed<'UserLite'>): Promise<boolean> {
		if (isDeletedReply(note)) return false;
		if (me?.id === note.userId) return this.canReadChannel(note.channelId, me.id);
		if (me != null && (await this.cacheService.getBlockedUserIds(me.id)).has(note.userId)) return false;
		const visibilityNote: NoteVisibilityData = {
			id: note.id, createdAt: this.idService.parse(note.id).date.toISOString(), userId: note.userId,
			user: author ?? await this.userEntityService.pack(note.user ?? note.userId, me),
			visibility: note.visibility, visibleUserIds: note.visibleUserIds, mentions: note.mentions,
			channelId: note.channelId ?? undefined,
			reply: note.replyUserId == null ? null : { userId: note.replyUserId },
		};
		this.treatVisibility(visibilityNote);
		return !await this.shouldHideNote(visibilityNote, me?.id ?? null);
	}

	@bindThis
	public async withMyRenoteReaction(note: Packed<'Note'>, meId: MiUser['id'] | null): Promise<Packed<'Note'>> {
		if (meId == null) return note;
		if (!isRenotePacked(note) || isQuotePacked(note)) return note;
		if (note.renote == null || Object.keys(note.renote.reactions).length === 0) return note;

		const myReactions = await this.populateMyReactions(note.renote, meId);

		return {
			...note,
			renote: {
				...note.renote,
				myReactions,
			},
		};
	}

	@bindThis
	public async isVisibleForMe(note: MiNote, meId: MiUser['id'] | null): Promise<boolean> {
		if (!await this.canReadChannel(note.channelId, meId)) return false;
		// This code must always be synchronized with the checks in QueryService.generateVisibilityQuery.
		// visibility が specified かつ自分が指定されていなかったら非表示
		if (note.visibility === 'specified') {
			if (meId == null) {
				return false;
			} else if (meId === note.userId) {
				return true;
			} else {
				// 指定されているかどうか
				return note.visibleUserIds.some(id => meId === id);
			}
		}

		// visibility が followers かつ自分が投稿者のフォロワーでなかったら非表示
		if (note.visibility === 'followers') {
			if (meId == null) {
				return false;
			} else if (meId === note.userId) {
				return true;
			} else if (note.replyUserId && (meId === note.replyUserId)) {
				// 自分の投稿に対するリプライ
				return true;
			} else if (note.mentions && note.mentions.some(id => meId === id)) {
				// 自分へのメンション
				return true;
			} else {
				// フォロワーかどうか
				const [following, user] = await Promise.all([
					this.followingsRepository.count({
						where: {
							followeeId: note.userId,
							followerId: meId,
						},
						take: 1,
					}),
					this.usersRepository.findOneByOrFail({ id: meId }),
				]);

				/* If we know the following, everyhting is fine.

				But if we do not know the following, it might be that both the
				author of the note and the author of the like are remote users,
				in which case we can never know the following. Instead we have
				to assume that the users are following each other.
				*/
				return following > 0 || (note.userHost != null && user.host != null);
			}
		}

		return true;
	}

	@bindThis
	public async packAttachedFiles(fileIds: MiNote['fileIds'], packedFiles: Map<MiNote['fileIds'][number], Packed<'DriveFile'> | null>): Promise<Packed<'DriveFile'>[]> {
		const missingIds = [];
		for (const id of fileIds) {
			if (!packedFiles.has(id)) missingIds.push(id);
		}
		if (missingIds.length) {
			const additionalMap = await this.driveFileEntityService.packManyByIdsMap(missingIds);
			for (const [k, v] of additionalMap) {
				packedFiles.set(k, v);
			}
		}
		return fileIds.map(id => packedFiles.get(id)).filter(x => x != null);
	}

	@bindThis
	public async pack(
		src: MiNote['id'] | MiNote,
		me?: { id: MiUser['id'] } | null | undefined,
		options?: {
			detail?: boolean;
			skipHide?: boolean;
			withCommentPermission?: boolean;
			withReactionAndUserPairCache?: boolean;
			_hint_?: {
				bufferedReactions: Map<MiNote['id'], { deltas: Record<string, number>; pairs: ([MiUser['id'], string])[] }> | null;
				myReactions: Map<MiNote['id'], string[]>;
				favorites: Map<MiNote['id'], NoteFavoriteState>;
				packedFiles: Map<MiNote['fileIds'][number], Packed<'DriveFile'> | null>;
				packedUsers: Map<MiUser['id'], Packed<'UserLite'>>
				noteLikes?: Map<MiNote['id'], Packed<'LikeState'>>;
				redPackets?: Map<MiNote['id'], NonNullable<Packed<'Note'>['redPacket']>>;
				reactionOrders?: Map<MiNote['id'], string[]>;
				commentCounts?: Map<MiNote['id'], number>;
				channelAccess?: Map<string, boolean>;
			};
		},
	): Promise<Packed<'Note'>> {
		const opts = Object.assign({
			detail: true,
			skipHide: false,
			withReactionAndUserPairCache: false,
		}, options);

		const meId = me ? me.id : null;
		const note = typeof src === 'object' ? src : await this.noteLoader.load(src);
		const blockedUserIds = meId != null && !opts.skipHide ? await this.cacheService.getBlockedUserIds(meId) : new Set<string>();
		const host = note.userHost;
		const deleted = isDeletedReply(note);
		const likeStates = deleted ? null : opts._hint_?.noteLikes?.has(note.id)
			? opts._hint_.noteLikes
			: await this.noteLikeService.getStates([note.id], me);
		const likes = likeStates?.get(note.id) ?? { likeCount: 0, isLiked: false, likeUsers: [] };
		const favorites = deleted ? { favoritesCount: 0, isFavorited: false }
			: opts._hint_?.favorites.get(note.id) ?? (await this.getFavoriteStates([note.id], meId)).get(note.id)!;

		const bufferedReactions = deleted ? { deltas: {}, pairs: [] } : opts._hint_?.bufferedReactions != null
			? (opts._hint_.bufferedReactions.get(note.id) ?? { deltas: {}, pairs: [] })
			: this.meta.enableReactionsBuffering
				? await this.reactionsBufferingService.get(note.id)
				: { deltas: {}, pairs: [] };
		const mergedReactions = deleted ? {} : this.reactionService.convertLegacyReactions(this.reactionsBufferingService.mergeReactions(note.reactions, bufferedReactions.deltas ?? {}));
		// 只有一种回应时顺序无关，不额外查询。
		const reactions = Object.keys(mergedReactions).length < 2 ? mergedReactions : orderReactions(mergedReactions,
			opts._hint_?.reactionOrders?.has(note.id)
				? opts._hint_.reactionOrders.get(note.id)
				: (await this.getReactionOrders([note.id])).get(note.id));

		const reactionAndUserPairCache = note.reactionAndUserPairCache.concat(bufferedReactions.pairs.map(x => x.join('/')));
		const myReactions = meId && opts.detail && !deleted ? await this.populateMyReactions(note, meId, options?._hint_) : [];

		let text = note.text;

		if (note.name && (note.url ?? note.uri)) {
			text = `【${note.name}】\n${(note.text ?? '').trim()}\n\n${note.url ?? note.uri}`;
		}

		const channel = note.channelId
			? note.channel
				? note.channel
				: await this.channelsRepository.findOneBy({ id: note.channelId })
			: null;

		const reactionEmojiNames = Object.keys(reactions)
			.filter(x => x.startsWith(':') && x.includes('@') && !x.includes('@.')) // リモートカスタム絵文字のみ
			.map(x => this.reactionService.decodeReaction(x).reaction.replaceAll(':', ''));
		const packedFiles = options?._hint_?.packedFiles;
		const packedUsers = options?._hint_?.packedUsers;

		const packed: Packed<'Note'> = await awaitAll({
			id: note.id,
			isDeleted: deleted || undefined,
			deletedBy: deleted ? note.deletedBy ?? undefined : undefined,
			...likes,
			createdAt: this.idService.parse(note.id).date.toISOString(),
			userId: note.userId,
			user: packedUsers?.get(note.userId) ?? this.userEntityService.pack(note.user ?? note.userId, me, { includeProfessionalProfile: true }),
			text: text,
			visibility: note.visibility,
			localOnly: note.localOnly,
			reactionAcceptance: note.reactionAcceptance,
			commentPolicy: note.commentPolicy,
			commentMinFollowDays: note.commentMinFollowDays,
			visibleUserIds: note.visibility === 'specified' ? note.visibleUserIds : undefined,
			renoteCount: note.renoteCount,
			repliesCount: deleted ? 0 : opts._hint_?.commentCounts?.get(note.id)
				?? countNoteComments(this.notesRepository, this.queryService, me, [note.id]).then(counts => counts.get(note.id) ?? 0),
			viewsCount: deleted ? 0 : note.viewsCount,
			favoritesCount: favorites.favoritesCount,
			reactionCount: Object.values(reactions).reduce((a, b) => a + b, 0),
			reactions: reactions,
			reactionEmojis: this.customEmojiService.populateEmojis(reactionEmojiNames, host),
			reactionAndUserPairCache: opts.withReactionAndUserPairCache ? reactionAndUserPairCache : undefined,
			emojis: host != null ? this.customEmojiService.populateEmojis(note.emojis, host) : undefined,
			tags: note.tags.length > 0 ? note.tags : undefined,
			fileIds: note.fileIds,
			files: packedFiles != null ? this.packAttachedFiles(note.fileIds, packedFiles) : this.driveFileEntityService.packManyByIds(note.fileIds),
			replyId: note.replyId,
			renoteId: deleted ? null : note.renoteId,
			isPublishedReply: note.replyId != null && note.renoteId == null ? !isOrdinaryReply(note) : undefined,
			channelId: note.channelId ?? undefined,
			channel: channel ? {
				id: channel.id,
				name: channel.name,
				color: channel.color,
				isSensitive: channel.isSensitive,
				allowRenoteToExternal: channel.listingType === 'free' && channel.allowRenoteToExternal,
				userId: channel.userId,
			} : undefined,
			mentions: note.mentions.length > 0 ? note.mentions : undefined,
			hasPoll: !deleted && note.hasPoll || undefined,
			hasRedPacket: !deleted && note.hasRedPacket || undefined,
			redPacket: !deleted && note.hasRedPacket
				? opts._hint_?.redPackets?.has(note.id)
					? opts._hint_.redPackets.get(note.id)
					: note.redPacketId ? this.redPacketService.packById(note.redPacketId, me) : undefined
				: undefined,
			uri: note.uri ?? undefined,
			url: note.url ?? undefined,

			...(opts.detail ? {
				clippedCount: note.clippedCount,

				// そもそもJOINしていない場合はundefined、JOINしたけど存在していなかった場合はnullで区別される
				reply: (note.replyId && note.reply === null) ? null : note.replyId ? nullIfEntityNotFound(this.pack(note.reply ?? note.replyId, me, {
					detail: false,
					skipHide: opts.skipHide,
					withReactionAndUserPairCache: opts.withReactionAndUserPairCache,
					_hint_: options?._hint_,
				})) : undefined,

				// そもそもJOINしていない場合はundefined、JOINしたけど存在していなかった場合はnullで区別される
				renote: deleted ? undefined : (note.renoteId && note.renote === null) ? null : note.renoteId ? nullIfEntityNotFound(this.pack(note.renote ?? note.renoteId, me, {
					detail: true,
					skipHide: opts.skipHide,
					withReactionAndUserPairCache: opts.withReactionAndUserPairCache,
					_hint_: options?._hint_,
				})) : undefined,

				poll: !deleted && note.hasPoll ? this.populatePoll(note, meId) : undefined,

				...(meId ? { myReactions } : {}),

			} : {}),

			...(meId ? {
				isFavorited: favorites.isFavorited,
			} : {}),
		});

		this.treatVisibility(packed);

		if (!opts.skipHide && (await this.shouldHideNote(packed, meId, opts._hint_?.channelAccess))) {
			this.hideNote(packed);
		}
		for (const relation of ['reply', 'renote'] as const) {
			if (packed[relation] && blockedUserIds.has(packed[relation].userId)) packed[relation] = null;
		}
		if (blockedUserIds.has(note.userId)) {
			packed.reply = null;
			packed.renote = null;
			packed.tags = undefined;
			packed.reactions = {};
			packed.reactionCount = 0;
			packed.reactionEmojis = {};
			packed.reactionAndUserPairCache = undefined;
		}

		if (opts.withCommentPermission) {
			const root = packed.isHidden || deleted ? undefined : note.replyId == null ? note :
				(await getNoteReplyAncestors(this.notesRepository, note.replyId)).find(ancestor => ancestor.replyId == null);
			if (root && (root.id === note.id || await this.isContentVisible(root, me))) {
				packed.commentPolicy = root.commentPolicy;
				packed.commentMinFollowDays = root.commentMinFollowDays;
				packed.commentRootId = root.id;
				packed.canComment = await canCommentOnContent(this.notesRepository.manager, this.idService, root, meId);
			} else {
				packed.commentPolicy = 'closed';
				packed.commentMinFollowDays = 0;
				packed.canComment = false;
			}
		}

		return packed;
	}

	@bindThis
	public async packMany(
		notes: MiNote[],
		me?: { id: MiUser['id'] } | null | undefined,
		options?: {
			detail?: boolean;
			skipHide?: boolean;
			commentCounts?: Map<MiNote['id'], number>;
		},
	) {
		if (notes.length === 0) return [];
		const channelIds = [...new Set(notes.flatMap(n => [n.channelId, n.reply?.channelId, n.renote?.channelId]).filter(id => id != null))];
		const channelAccess = !options?.skipHide && channelIds.length ? await readableChannels(this.channelsRepository.manager, channelIds, me?.id ?? null) : undefined;
		if (channelAccess) {
			notes = notes.filter(n => n.channelId == null || channelAccess.get(n.channelId));
			if (notes.length === 0) return [];
		}
		if (me != null && !options?.skipHide) {
			const blockedUserIds = await this.cacheService.getBlockedUserIds(me.id);
			notes = notes.filter(note => !blockedUserIds.has(note.userId));
			if (notes.length === 0) return [];
		}

		const bufferedReactions = this.meta.enableReactionsBuffering ? await this.reactionsBufferingService.getMany([...getReactionNoteIds(notes)]) : null;

		const meId = me ? me.id : null;
		const myReactionsMap = new Map<MiNote['id'], string[]>([...getReactionNoteIds(notes)].map(id => [id, []]));
		if (meId) {
			// 完整读取自己的回应，不能再用缓存中的第一条代表全部状态。
			const records = await this.noteReactionsRepository.find({
				where: { userId: meId, noteId: In([...myReactionsMap.keys()]) }, order: { id: 'ASC' },
			});
			for (const record of records) myReactionsMap.get(record.noteId)?.push(record.reaction);
		}

		// 本体、回复与引用目标一并统计，避免列表逐条查询互动数。
		const interactionTargetIds = [...new Set(notes.flatMap(note => [note.id, note.replyId, note.renoteId]).filter(id => id != null))];
		const [favorites, commentCounts] = await Promise.all([
			this.getFavoriteStates(interactionTargetIds, meId),
			options?.commentCounts ?? countNoteComments(this.notesRepository, this.queryService, me, interactionTargetIds),
		]);

		await this.customEmojiService.prefetchEmojis(this.aggregateNoteEmojis(notes));
		// TODO: 本当は renote とか reply がないのに renoteId とか replyId があったらここで解決しておく
		const fileIds = notes.map(n => [n.fileIds, n.renote?.fileIds, n.reply?.fileIds]).flat(2).filter(x => x != null);
		const packedFiles = fileIds.length > 0 ? await this.driveFileEntityService.packManyByIdsMap(fileIds) : new Map();
		const users = new Map<MiUser['id'], MiUser['id'] | MiUser>();
		for (const user of [
			...notes.map(({ user, userId }) => user ?? userId),
			...notes.map(({ replyUserId }) => replyUserId).filter(x => x != null),
			...notes.map(({ renoteUserId }) => renoteUserId).filter(x => x != null),
		]) {
			const userId = typeof user === 'string' ? user : user.id;
			if (typeof user !== 'string' || !users.has(userId)) {
				users.set(userId, user);
			}
		}
		const packedUsers = await this.userEntityService.packMany([...users.values()], me, { includeProfessionalProfile: true })
			.then(users => new Map(users.map(u => [u.id, u])));
		const noteLikes = await this.noteLikeService.getStates(interactionTargetIds, me);
		const packetNotes = notes.flatMap(note => [note, note.reply, note.renote])
			.filter((note): note is MiNote => note != null && note.redPacketId != null && !isDeletedReply(note));
		const packetSummaries = packetNotes.length > 0
			? await this.redPacketService.packByIds([...new Set(packetNotes.map(note => note.redPacketId!))], me)
			: new Map();
		const redPackets = new Map(packetNotes.flatMap(note => {
			const packet = packetSummaries.get(note.redPacketId!);
			return packet ? [[note.id, packet] as const] : [];
		}));
		// 本体、回复与引用目标一并查询，避免逐条补查。
		const reactionOrderNotes = notes.flatMap(note => [note, note.reply, note.renote])
			.filter((note): note is MiNote => note != null && Object.keys(note.reactions).length > 1);
		const reactionOrders = await this.getReactionOrders([...new Set(reactionOrderNotes.map(note => note.id))]);
		for (const note of reactionOrderNotes) if (!reactionOrders.has(note.id)) reactionOrders.set(note.id, []);

		return await Promise.all(notes.map(n => this.pack(n, me, {
			...options,
			_hint_: {
				bufferedReactions,
				myReactions: myReactionsMap,
				favorites,
				packedFiles,
				packedUsers,
				noteLikes,
				redPackets,
				reactionOrders,
				commentCounts,
				channelAccess,
			},
		})));
	}

	@bindThis
	public aggregateNoteEmojis(notes: MiNote[]) {
		const emojis: { name: string | null; host: string | null; }[] = [];
		const pushEmojis = (names: string[], host: string | null) => {
			for (const name of names) {
				emojis.push(this.customEmojiService.parseEmojiStr(name, host));
			}
		};

		const processedUserIds = new Set<MiUser['id']>();
		const pushUserEmojis = (user: MiUser, host: string | null) => {
			if (processedUserIds.has(user.id)) return;
			processedUserIds.add(user.id);
			pushEmojis(user.emojis, host);
		};

		for (const note of notes) {
			pushEmojis(note.emojis, note.userHost);
			if (note.renote) {
				pushEmojis(note.renote.emojis, note.renote.userHost);
				if (note.renote.user) {
					pushUserEmojis(note.renote.user, note.renote.userHost);
				}
			}
			for (const reaction of Object.keys(note.reactions)) {
				const decoded = this.reactionService.decodeReaction(reaction);
				if (decoded.name != null) emojis.push({ name: decoded.name, host: decoded.host ?? null });
			}
			if (note.user) {
				pushUserEmojis(note.user, note.userHost);
			}
		}
		return emojis.filter(x => x.name != null && x.host != null) as { name: string; host: string; }[];
	}

	@bindThis
	private findNoteOrFail(id: string): Promise<MiNote> {
		return this.notesRepository.findOneOrFail({
			where: { id },
			relations: {
				user: true,
				renote: true,
				reply: true,
			},
		});
	}

	@bindThis
	public async fetchDiffs(noteIds: MiNote['id'][], me?: { id: MiUser['id'] } | null) {
		const meId = me?.id ?? null;
		if (noteIds.length === 0) return [];
		if (meId == null && this.meta.loginRequired) return [];

		const fetched = await this.notesRepository.find({
			where: {
				id: In(noteIds),
			},
			select: {
				id: true,
				threadId: true,
				channelId: true,
				userId: true,
				userHost: true,
				visibility: true,
				visibleUserIds: true,
				mentions: true,
				replyUserId: true,
				reactions: true,
				reactionAndUserPairCache: true,
				renoteCount: true,
				viewsCount: true,
				deletedBy: true,
			},
		});

		const notes: MiNote[] = [];
		const blockedUserIds = meId != null ? await this.cacheService.getBlockedUserIds(meId) : new Set<string>();
		for (const note of fetched) {
			if (!blockedUserIds.has(note.userId) && await this.isVisibleForMe(note, meId)) {
				notes.push(note);
			}
		}

		const bufferedReactionsMap = this.meta.enableReactionsBuffering ? await this.reactionsBufferingService.getMany(noteIds) : null;
		const authors = await this.userEntityService.packMany([...new Set(notes.map(note => note.userId))], me);
		const authorsById = new Map(authors.map(user => [user.id, user]));
		const visible = await Promise.all(notes.map(note => this.isContentVisible(note, me, authorsById.get(note.userId))));
		const visibleNoteIds = notes.filter((_note, index) => visible[index]).map(note => note.id);
		const [likeStates, favoriteStates, ownReactions, reactionOrders, commentCounts] = await Promise.all([
			this.noteLikeService.getStates(visibleNoteIds, me),
			this.getFavoriteStates(visibleNoteIds, me?.id ?? null),
			meId ? this.noteReactionsRepository.find({ where: { userId: meId, noteId: In(visibleNoteIds) }, order: { id: 'ASC' } }) : [],
			this.getReactionOrders(notes.filter(note => Object.keys(note.reactions).length > 1 || bufferedReactionsMap?.has(note.id)).map(note => note.id)),
			countNoteComments(this.notesRepository, this.queryService, me, visibleNoteIds),
		]);
		const visibleIds = new Set(visibleNoteIds);
		const ownReactionsByNote = new Map<string, string[]>();
		for (const record of ownReactions) {
			const reactions = ownReactionsByNote.get(record.noteId) ?? [];
			reactions.push(this.reactionService.convertLegacyReaction(record.reaction));
			ownReactionsByNote.set(record.noteId, reactions);
		}

		const packings = notes.filter(note => !isDeletedReply(note)).map(note => {
			const bufferedReactions = bufferedReactionsMap?.get(note.id);
			//const reactionAndUserPairCache = note.reactionAndUserPairCache.concat(bufferedReactions.pairs.map(x => x.join('/')));

			const reactions = orderReactions(this.reactionService.convertLegacyReactions(this.reactionsBufferingService.mergeReactions(note.reactions, bufferedReactions?.deltas ?? {})), reactionOrders.get(note.id));

			const reactionEmojiNames = Object.keys(reactions)
				.filter(x => x.startsWith(':') && x.includes('@') && !x.includes('@.')) // リモートカスタム絵文字のみ
				.map(x => this.reactionService.decodeReaction(x).reaction.replaceAll(':', ''));

			return this.customEmojiService.populateEmojis(reactionEmojiNames, note.userHost).then(reactionEmojis => ({
				id: note.id,
				...(likeStates.get(note.id) ?? { likeCount: 0, isLiked: false, likeUsers: [] }),
				...(favoriteStates.get(note.id) ?? { favoritesCount: 0, isFavorited: false }),
				viewsCount: visibleIds.has(note.id) ? note.viewsCount : 0,
				reactions,
				myReactions: ownReactionsByNote.get(note.id) ?? [],
				reactionEmojis,
				repliesCount: commentCounts.get(note.id) ?? 0,
				renoteCount: note.renoteCount,
			}));
		});
		const deletedPackings = notes.filter(note => isDeletedReply(note)).map(note => ({
			id: note.id,
			isDeleted: true as const,
			deletedBy: note.deletedBy,
			likeCount: 0, isLiked: false, likeUsers: [],
			favoritesCount: 0, isFavorited: false, viewsCount: 0,
			myReactions: [],
			reactions: {}, reactionEmojis: {}, repliesCount: 0, renoteCount: 0,
		}));

		return await Promise.all([...packings, ...deletedPackings]);
	}
}
