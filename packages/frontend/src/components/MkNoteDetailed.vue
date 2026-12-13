<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div
	v-if="!blocked && !muted && !hideByPlugin && !isDeleted"
	ref="rootEl"
	v-hotkey="keymap"
	:class="[$style.root, { [$style.standalone]: standalone }]"
	:style="appearNote.channel ? { '--MI-channelColor': appearNote.channel.color } : undefined"
	tabindex="0"
>
	<div :class="$style.section">
		<div v-if="appearNote.replyId && !standalone" :class="$style.replyThread">
			<div v-for="parentNote in replyThread" :key="parentNote.id" :class="$style.replyThreadItem">
				<MkNote :note="parentNote" :showReplyTo="false" :withThreadLine="true" :threadAuthor="threadAuthor" :class="$style.replyThreadNote"/>
			</div>
			<div v-if="replyThread.length === 0" :class="$style.deletedReply">{{ getDeletedText(appearNote.reply?.deletedBy) }}</div>
		</div>
		<div v-if="isRenote" :class="$style.renote">
			<i class="ti ti-repeat" :class="$style.renoteIcon"></i>{{ ' ' }}
			<span :class="$style.renoteText">
				<span :class="$style.renoteName">
					<span v-if="isMyRenote">{{ i18n.ts.you }}</span>
					<MkUserName v-else :user="note.user"/>
				</span>{{ ' ' }}{{ i18n.ts.renoted }}
			</span>
			<div :class="$style.renoteInfo">
				<button ref="renoteTime" type="button" class="_button" :class="$style.renoteTime" :aria-label="i18n.ts.renoteDetails" aria-haspopup="menu" :aria-expanded="isPopupMenuOpen(renoteTime)" @click.stop="showRenoteMenu()">
					<i class="ti ti-dots" aria-hidden="true"></i><MkTime :time="note.createdAt"/>
				</button>
				<span v-if="note.visibility !== 'public'" style="margin-left: 0.5em;" :title="i18n.ts._visibility[note.visibility]">
					<i v-if="note.visibility === 'home'" class="ti ti-home"></i>
					<i v-else-if="note.visibility === 'followers'" class="ti ti-lock"></i>
					<i v-else-if="note.visibility === 'specified'" ref="specified" class="ti ti-mail"></i>
				</span>
			</div>
		</div>
		<div v-if="isRenoteTargetDeleted" :class="$style.deleted">
			<span>{{ getDeletedRenoteText(renoteTargetDeletedBy) }}</span>
			<button v-if="isMyRenote" type="button" class="_textButton" :class="$style.deletedRenoteAction" @click.stop="deleteRenote()">
				<i class="ti ti-trash" aria-hidden="true"></i>
				<span>{{ i18n.ts.unrenote }}</span>
			</button>
		</div>
		<article v-else ref="viewEl" :class="$style.note" @contextmenu.stop="onContextmenu">
			<div :class="$style.noteHeader">
				<MkAvatar :class="$style.noteHeaderAvatar" :user="appearNote.user" link preview/>
				<div :class="$style.noteHeaderBody">
					<MkNoteHeader :note="appearNote" :viewsCount="$appearNote.viewsCount" detailLayout/>
					<MkInstanceTicker v-if="showTicker" :host="appearNote.user.host" :instance="appearNote.user.instance"/>
				</div>
				<div v-if="appearNote.visibility !== 'public'" :class="$style.noteVisibility" :title="i18n.ts._visibility[appearNote.visibility]">
					<i v-if="appearNote.visibility === 'home'" class="ti ti-home"></i>
					<i v-else-if="appearNote.visibility === 'followers'" class="ti ti-lock"></i>
					<i v-else-if="appearNote.visibility === 'specified'" class="ti ti-mail"></i>
				</div>
				<button ref="menuButton" type="button" class="_button" :class="$style.noteHeaderMenuButton" :aria-label="i18n.ts.more" aria-haspopup="menu" :aria-expanded="isPopupMenuOpen(menuButton)" @click.stop="showMenu()">
					<i class="ti ti-dots" aria-hidden="true"></i>
				</button>
			</div>
			<div :class="$style.main">
				<div :class="$style.noteContent">
					<div :class="$style.content">
						<span v-if="appearNote.isHidden" :class="$style.hiddenContent">
							<span :class="$style.hiddenContentTitle"><i class="ti ti-lock" aria-hidden="true"></i>{{ i18n.ts.invisibleNote }}</span>
							<span :class="$style.hiddenContentDivider" aria-hidden="true"></span>
						</span>
						<Mfm
							v-if="appearNote.text"
							:parsedNodes="displayNodes"
							:text="appearNote.text"
							:author="appearNote.user"
							:nyaize="'respect'"
							:emojiUrls="appearNote.emojis"
							:enableEmojiMenu="true"
							:enableEmojiMenuReaction="true"
							class="_selectable"
						/>
						<a v-if="appearNote.renote != null" :class="$style.rn">RN:</a>
						<div v-if="translating || translation" :class="$style.translation">
							<MkLoading v-if="translating" mini/>
							<div v-else-if="translation">
								<b>{{ i18n.tsx.translatedFrom({ x: translation.sourceLang }) }}: </b>
								<Mfm :text="translation.text" :author="appearNote.user" :nyaize="'respect'" :emojiUrls="appearNote.emojis" class="_selectable"/>
							</div>
						</div>
						<div v-if="appearNote.files && appearNote.files.length > 0">
							<MkMediaList ref="galleryEl" :mediaList="appearNote.files" :user="appearNote.user"/>
						</div>
						<MkRedPacket v-if="appearNote.redPacket" :redPacketId="appearNote.redPacket.id" :authorId="appearNote.userId" :redPacket="appearNote.redPacket" :author="appearNote.user"/>
						<MkPoll
							v-if="appearNote.poll"
							:noteId="appearNote.id"
							:multiple="appearNote.poll.multiple"
							:expiresAt="appearNote.poll.expiresAt"
							:choices="$appearNote.pollChoices"
							:author="appearNote.user"
							:emojiUrls="appearNote.emojis"
						/>
						<div v-if="isEnabledUrlPreview">
							<MkUrlPreview v-for="url in urls" :key="url" :url="url" :compact="true" :detail="false" :class="$style.urlPreview"/>
						</div>
						<div v-if="appearNote.renoteId && appearNote.renoteId !== appearNote.replyId" :class="$style.quote"><MkNoteSimple :note="appearNote?.renote ?? null" :class="$style.quoteNote"/></div>
					</div>
				</div>
				<MkTipSection v-if="!appearNote.isHidden && appearNote.user.host == null" :key="appearNote.id" :class="$style.tipSection" :recipient="appearNote.user" targetType="note" :targetId="appearNote.id"/>
				<div :id="standalone ? `reactions-${appearNote.id}` : undefined" ref="reactionsEl" :class="$style.reactionsAnchor" tabindex="-1">
					<MkReactionsViewer
						v-if="appearNote.reactionAcceptance !== 'likeOnly'"
						:reactions="emojiReactions"
						:reactionEmojis="$reactionNote.reactionEmojis"
						:myReactions="myEmojiReactions"
						:noteId="reactionNote.id"
						canAdd
						@add="react(undefined, $event.currentTarget as HTMLElement)"
					>
					</MkReactionsViewer>

					<div :class="$style.tagsAndLikeRow">
						<MkNoteTags :tags="topics.tags"/>
						<MkLikeSummary :noteId="appearNote.id" :count="$appearNote.likeCount" :users="$appearNote.likeUsers"/>
					</div>
				</div>
			</div>

		</article>
	</div>
	<!-- 详情页的评论单独成卡，带“评论 N”标题，不再分转发和回应标签。 -->
	<div v-if="standalone && !isRenoteTargetDeleted" ref="activityEl">
		<MkComments ref="commentForm" :source="{ type: 'note', note: appearNote, threadAuthor }" :detailPath="`/notes/${note.id}`"/>
	</div>
	<div v-else-if="!isRenoteTargetDeleted" ref="activityEl">
		<div class="_tabList" :class="$style.tabs">
			<button class="_button _tabUnderline" :class="[$style.tab, { [$style.tabActive]: tab === 'replies', _tabUnderlineAnimated: prefer.s.animation }]" @click="tab = 'replies'"><i class="ti ti-message-circle"></i> {{ i18n.ts.replies }}</button>
			<button class="_button _tabUnderline" :class="[$style.tab, { [$style.tabActive]: tab === 'renotes', _tabUnderlineAnimated: prefer.s.animation }]" @click="tab = 'renotes'"><i class="ti ti-repeat"></i> {{ i18n.ts.renotes }}</button>
			<button class="_button _tabUnderline" :class="[$style.tab, { [$style.tabActive]: tab === 'reactions', _tabUnderlineAnimated: prefer.s.animation }]" @click="tab = 'reactions'"><i class="ti ti-mood-happy"></i> {{ i18n.ts.reactions }}</button>
		</div>
		<div>
			<MkComments ref="commentForm" :source="{ type: 'note', note: appearNote, threadAuthor }" :panel="false" :showHeading="false" :showThreads="tab === 'replies'"/>
			<div v-if="tab === 'renotes'">
				<MkPagination pageEmpty :paginator="renotesPaginator" :autoLoad="false">
					<template #default="{ items }">
						<div :class="$style.tab_renotes">
							<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(min(270px, 100%), 1fr)); grid-gap: 12px;">
								<MkA v-for="item in items" :key="item.id" :to="userPage(item.user)">
									<MkUserCardMini :user="item.user" :withChart="false"/>
								</MkA>
							</div>
						</div>
					</template>
				</MkPagination>
			</div>
			<div v-else-if="tab === 'reactions'">
				<MkResult v-if="Object.keys(emojiReactions).length === 0" type="empty"/>
				<div v-else :class="$style.tab_reactions">
					<div class="_tabList" :class="$style.reactionTabs">
						<button v-for="reaction in Object.keys(emojiReactions)" :key="reaction" :class="[$style.reactionTab, { [$style.reactionTabActive]: reactionTabType === reaction, _tabUnderlineAnimated: prefer.s.animation }]" class="_button _tabUnderline" @click="reactionTabType = reaction">
							<MkReactionIcon :reaction="reaction"/>
							<span style="margin-left: 4px;">{{ emojiReactions[reaction] }}</span>
						</button>
					</div>
					<MkPagination v-if="reactionTabType" :key="reactionTabType" :paginator="reactionsPaginator">
						<template #default="{ items }">
							<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(min(270px, 100%), 1fr)); grid-gap: 12px;">
								<MkA v-for="item in items" :key="item.id" :to="userPage(item.user)">
									<MkUserCardMini :user="item.user" :withChart="false"/>
								</MkA>
							</div>
						</template>
					</MkPagination>
				</div>
			</div>
		</div>
	</div>
</div>
<MkInfo v-else-if="blocked">{{ i18n.ts.blockedContent }}</MkInfo>
<div v-else-if="isDeleted && !standalone" :class="$style.deleted">{{ getDeletedText(deletedBy) }}</div>
<div v-else-if="!blocked && muted" class="_panel">
	<div :class="$style.muted" @click="muted = false">
		<I18n :src="i18n.ts.userSaysSomething" tag="small">
			<template #name>
				<MkA v-user-preview="appearNote.userId" :to="userPage(appearNote.user)">
					<MkUserName :user="appearNote.user"/>
				</MkA>
			</template>
		</I18n>
	</div>
</div>
</template>

<script lang="ts" setup>
import { inject, provide, ref, useTemplateRef, markRaw, computed, onBeforeUnmount, watch, nextTick } from 'vue';
import * as Misskey from 'misskey-js';
import { useNote } from '@/composables/use-note.js';
import { isPopupMenuOpen } from '@/composables/use-popup-menu-anchor.js';
import { prefer } from '@/preferences.js';
import { i18n } from '@/i18n.js';
import { getMyReactions, isEmojiReaction } from '@/utility/normalize-reaction.js';
import { userPage } from '@@/js/user.js';
import { isEnabledUrlPreview } from '@/utility/url-preview.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { getNoteDisplayNodes, getNoteThreadAuthor } from '@/utility/note-display.js';
import { DI } from '@/di.js';
import { useRouter } from '@/router.js';
import { useGlobalEvent } from '@/events.js';
import { getDeletedRenoteText, getDeletedText, toDeletedNote } from '@/utility/deleted-note.js';
import { $i } from '@/i.js';
import MkLikeSummary from '@/components/MkLikeSummary.vue';
import MkNoteTags from '@/components/MkNoteTags.vue';
import { getNoteTopics } from '@/utility/note-topics.js';
import type { Keymap } from '@/utility/hotkey.js';
import type { MenuItem } from '@/types/menu.js';

// コンポーネント外部の依存関係
import MkComments from '@/components/MkComments.vue';
import MkInfo from '@/components/MkInfo.vue';
import MkNote from '@/components/MkNote.vue';
import MkNoteSimple from '@/components/MkNoteSimple.vue';
import MkNoteHeader from '@/components/MkNoteHeader.vue';
import MkReactionsViewer from '@/components/MkReactionsViewer.vue';
import MkMediaList from '@/components/MkMediaList.vue';
import MkPoll from '@/components/MkPoll.vue';
import MkRedPacket from '@/components/MkRedPacket.vue';
import MkTipSection from '@/components/MkTipSection.vue';
import MkUrlPreview from '@/components/MkUrlPreview.vue';
import MkInstanceTicker from '@/components/MkInstanceTicker.vue';
import MkUserCardMini from '@/components/MkUserCardMini.vue';
import MkPagination from '@/components/MkPagination.vue';
import MkReactionIcon from '@/components/MkReactionIcon.vue';

const props = withDefaults(defineProps<{
	note: Misskey.entities.Note;
	initialTab?: 'replies' | 'renotes' | 'reactions';

	// 详情页：帖子和评论分成两张卡片。
	standalone?: boolean;
}>(), {
	initialTab: 'replies',
	standalone: false,
});

// 周辺コンテキストのインジェクト
const inChannel = inject(DI.inChannel, null);

// Template Refsの定義
const rootEl = useTemplateRef('rootEl');
const viewEl = useTemplateRef('viewEl');
const menuButton = useTemplateRef('menuButton');
const renoteTime = useTemplateRef('renoteTime');
const galleryEl = useTemplateRef('galleryEl');
const activityEl = useTemplateRef('activityEl');
const reactionsEl = useTemplateRef('reactionsEl');

// コンポーサブルの呼び出し
const {
	note,
	appearNote,
	$appearNote,
	reactionNote,
	$reactionNote,
	hideByPlugin,
	blocked,
	isRenote,
	isDeleted,
	deletedBy,
	translating,
	translation,
	muted,
	canRenote,
	isMyRenote,
	isRenoteTargetDeleted,
	renoteTargetDeletedBy,
	parsed,
	urls,
	showTicker,

	// 関数群
	renote,
	showRenoteMenu,
	deleteRenote,
	react,
	reactViaMfmEmoji,
	toggleReact,
	onContextmenu,
	showMenu,
	clip,
	toggleLike,
	blur,
} = useNote(props, {
	rootEl,
	viewEl,
	menuButton,
	renoteTime,
	renoteButton: menuButton,
	reactButton: menuButton,
	clipButton: menuButton,
}, {
	inChannel,
	withShareFallback: true,
	additionalMenuItems: getDetailMenuItems,
});

const router = useRouter();
const pageActive = inject(DI.pageActive, ref(true));
const restoringScroll = inject(DI.routeScrollPending, ref(false));
const hasScrollSnapshot = inject(DI.routeScrollHasSnapshot, ref(false));
// 慢请求完成后仍能定位回应；前进后退优先恢复用户原来的阅读位置。
const reactionsRequested = computed(() => {
	if (!props.standalone) return false;
	const route = router.currentRef.value._parsedRoute;
	return route.fullPath.split(/[?#]/)[0].replace(/\/$/, '') === `/notes/${props.note.id}` && route.hash === `reactions-${appearNote.id}`;
});
watch([reactionsEl, pageActive, restoringScroll, reactionsRequested], () => {
	if (!reactionsRequested.value || !pageActive.value || restoringScroll.value || hasScrollSnapshot.value) return;
	reactionsEl.value?.scrollIntoView({ behavior: 'instant', block: 'start' });
	reactionsEl.value?.focus({ preventScroll: true });
}, { flush: 'post' });

// provide
provide(DI.mfmEmojiReactCallback, reactViaMfmEmoji);

// MkNoteDetailed固有
const tab = ref(props.initialTab);
watch(() => props.initialTab, value => {
	tab.value = value;
});
const reactionTabType = ref<string | null>(null);
const commentForm = useTemplateRef('commentForm');

function getDetailMenuItems(): MenuItem[] {
	const actions: MenuItem[] = [{
		icon: $appearNote.isLiked ? 'ti ti-heart-filled' : 'ti ti-heart',
		text: $appearNote.isLiked ? i18n.ts.unlike : i18n.ts.like,
		action: toggleLike,
	}];
	if (canRenote) actions.push({ icon: 'ti ti-repeat', text: i18n.ts.renote, action: renote });
	if (isRenote) actions.push({ icon: 'ti ti-dots', text: i18n.ts.renoteDetails, action: showRenoteMenu });
	actions.push({
		icon: 'ti ti-mood-happy',
		text: appearNote.reactionAcceptance === 'likeOnly' && myEmojiReaction.value ? i18n.ts.cancelReaction : i18n.ts._chat.addReaction,
		action: () => toggleReact(),
	}, { type: 'divider' });
	return actions;
}

async function showReplies() {
	tab.value = 'replies';
	await nextTick();
	activityEl.value?.scrollIntoView({ behavior: prefer.s.animation ? 'smooth' : 'instant', block: 'start' });
	commentForm.value?.focus();
}

const renotesPaginator = markRaw(new PagedPaginator('notes/renotes', {
	params: {
		noteId: appearNote.id,
	},
}));

const reactionsPaginator = markRaw(new PagedPaginator('notes/reactions', {
	computedParams: computed(() => ({
		noteId: reactionNote.id,
		type: reactionTabType.value,
	})),
}));

const deletedReplySources = new Map<string, Misskey.entities.Note['deletedBy']>();
const repliesAbortController = new AbortController();
let disposed = false;

useGlobalEvent('noteDeleted', (noteId, _replyId, _renoteId, eventDeletedBy) => {
	deletedReplySources.set(noteId, eventDeletedBy ?? deletedReplySources.get(noteId));
	if (noteId === appearNote.id) {
		if (!isRenote) isDeleted.value = true;
		repliesAbortController.abort();
	}
});

onBeforeUnmount(() => {
	disposed = true;
	repliesAbortController.abort();
});

const conversation = ref<Misskey.entities.Note[]>([]);
const replyThread = computed(() => {
	const notes = [...conversation.value];
	if (appearNote.reply != null && !notes.some(note => note.id === appearNote.reply!.id)) {
		notes.push(appearNote.reply);
	}
	return notes;
});
const threadAuthor = computed(() => getNoteThreadAuthor(appearNote) ?? replyThread.value.find(note => note.replyId == null)?.user ?? null);
const topics = computed(() => getNoteTopics(appearNote, getNoteDisplayNodes(appearNote, appearNote.reply?.user ?? threadAuthor.value, parsed.value)));
const displayNodes = computed(() => topics.value.nodes);

function loadConversation() {
	if (appearNote.replyId == null) return;
	misskeyApi('notes/conversation', {
		noteId: appearNote.replyId,
	}, undefined, repliesAbortController.signal).then(res => {
		if (disposed || repliesAbortController.signal.aborted) return;
		conversation.value = res.reverse().map(note => deletedReplySources.has(note.id)
			? toDeletedNote(note, deletedReplySources.get(note.id))
			: note);
	}).catch(() => undefined);
}

// 上文会话提前加载，评论由公共组件自行加载。
loadConversation();

// 转发列表同样提前取好：MkPagination 关掉了 autoLoad，切到转发时才开始请求的话，
// 加载态和空占位的高度不同，第一次切换会跳一下。详情页不显示转发标签，不必请求。
if (!props.standalone) void renotesPaginator.reload();

// キーボードショートカットマップ
const keymap = {
	'r': () => showReplies(),
	'e|a|plus': () => react(),
	'q': () => renote(),
	'm': () => showMenu(),
	'c': () => {
		if (!prefer.s.showClipButtonInNoteFooter) return;
		clip();
	},
	'o': () => {
		galleryEl.value?.openGallery();
	},
	'esc': {
		allowRepeat: true,
		callback: () => blur(),
	},
} as const satisfies Keymap;
const emojiReactions = computed(() => Object.fromEntries(Object.entries($reactionNote.reactions).filter(([reaction]) => isEmojiReaction(reaction))));
const myEmojiReactions = computed(() => getMyReactions($reactionNote));
const myEmojiReaction = computed(() => myEmojiReactions.value.at(-1) ?? null);
</script>

<style lang="scss" module>
@use "../styles/community.scss";

.root {
	position: relative;
	font-size: 1.05em;
	transition: box-shadow 0.1s ease;
	overflow: clip;
	contain: content;

	&:focus-visible {
		outline: none;

		&::after {
			content: "";
			pointer-events: none;
			display: block;
			position: absolute;
			z-index: 10;
			top: 0;
			left: 0;
			right: 0;
			bottom: 0;
			margin: auto;
			width: calc(100% - 8px);
			height: calc(100% - 8px);
			border: dashed 2px var(--MI_THEME-focus);
			border-radius: var(--MI-radius);
			box-sizing: border-box;
		}
	}
}

// 详情页里帖子和评论是两张卡片，卡片之间露出页面底色；评论卡由公共评论组件自带。
.standalone {
	display: flex;
	flex-direction: column;
	gap: var(--MI-margin);
	overflow: visible;
	contain: none;

	> .section {
		overflow: clip;
		border-radius: var(--MI-cardRadius);
		background: var(--MI_THEME-panel);
	}

}

.replyThread {
	position: relative;

	~ .note {
		padding-top: 10px;
	}

	~ .renote {
		padding-top: 10px;
	}
}

.replyThreadItem {
	position: relative;

	&::after {
		content: "";
		position: absolute;
		z-index: 1;
		top: 100%;
		// Align the connector with the preceding MkNote avatar center.
		// MkNote 的任何断点都不改这两个值，所以这里可以写死
		left: calc(var(--MI-cardPadding) + 20px);
		width: 1px;
		height: 4px;
		border-radius: 999px;
		background: var(--MI_THEME-divider); // divider-exempt: thread connector line
		transform: translateX(-50%);
		pointer-events: none;
	}

	+ .replyThreadItem > .replyThreadNote {
		--MI-note-padding-top: 10px;
	}
}

.replyThreadNote {
	--MI-note-padding-bottom: 10px;
	position: relative;
	z-index: 2;
	font-size: 1em;
}

.deletedReply {
	padding: var(--MI-cardPadding) var(--MI-cardPadding) 10px;
	text-align: center;
	color: var(--MI_THEME-fgTransparentWeak);
}

.renote {
	display: flex;
	align-items: center;
	padding: var(--MI-cardPadding) var(--MI-cardPadding) 0;
	line-height: 20px;
	font-size: 0.9em;
	white-space: pre;
	color: var(--MI_THEME-fgTransparentWeak);
}

.renoteText {
	overflow: hidden;
	flex-shrink: 1;
	text-overflow: ellipsis;
	white-space: nowrap;
	color: inherit;
}

.renoteIcon {
	flex-shrink: 0;
}

.renoteName {
	color: inherit;
}

.renoteInfo {
	margin-inline-start: auto;
	font-size: calc(1em - 1px);
}

.renoteTime {
	display: inline-flex;
	align-items: center;
	gap: 4px;
	color: inherit;
}

.renote + .note {
	padding-top: 4px;
}

.note {
	padding: var(--MI-note-padding-top, var(--MI-cardPadding)) var(--MI-cardPadding) var(--MI-note-padding-bottom, var(--MI-cardPadding));
}

.main {
	min-width: 0;
}

.main > .tipSection {
	margin-bottom: var(--MI-contentHeaderGap);
}

.reactionsAnchor {
	scroll-margin-top: calc(var(--MI-stickyTop, 0px) + var(--MI-margin));
}

// 各区块共用卡片自身的内边距，间距由 community.noteBody 统一控制。
.tagsAndLikeRow {
	flex-wrap: wrap;
	min-width: 0;
}

.noteHeader {
	display: flex;
	position: relative;
	gap: 14px;
	margin-bottom: var(--MI-contentHeaderGap);
	align-items: center;
}

.noteHeaderAvatar {
	display: block;
	flex-shrink: 0;
	width: 32px;
	height: 32px;
}

.noteHeaderMenuButton {
	flex-shrink: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	// 抵消 .noteHeader 的 14px 间距，与左侧可见范围图标并排成组
	margin: 0 0 0 -10px;
	padding: 0 4px;
	color: var(--MI_THEME-fgTransparentWeak);

	&:hover {
		color: var(--MI_THEME-fgHighlighted);
	}
}

@media (hover: hover) and (pointer: fine) {
	.noteHeaderMenuButton:not([aria-expanded='true']) {
		opacity: 0;
	}

	.section:is(:hover, :has(:focus-visible)) > .note > .noteHeader > .noteHeaderMenuButton {
		opacity: 1;
	}
}

.noteHeaderBody {
	flex: 1;
	display: flex;
	flex-direction: column;
	justify-content: center;
	min-width: 0;
}

// 尺寸和内边距与右侧菜单按钮一致
.noteVisibility {
	flex-shrink: 0;
	display: flex;
	align-items: center;
	padding: 0 4px;
	color: var(--MI_THEME-fgTransparentWeak);
}

.noteContent {
	container-type: inline-size;
	overflow-wrap: break-word;
}

.hiddenContent {
	display: flex;
	flex-direction: column;
	align-items: stretch;
	gap: 12px;
	margin: 4px 0;
	padding: 16px 20px;
	border-radius: var(--MI-radius);
	background: color-mix(in srgb, var(--MI_THEME-fg) 8%, var(--MI_THEME-panel));
	color: var(--MI_THEME-fg);
	font-size: 0.92em;
	font-weight: 500;
	line-height: 1.5;
	cursor: default;
	box-sizing: border-box;
}

.hiddenContentTitle {
	display: flex;
	align-items: center;
	gap: 6px;
}

.hiddenContentTitle > i {
	flex: 0 0 auto;
	color: var(--MI_THEME-accent);
}

.hiddenContentDivider {
	display: block;
	width: 100%;
	border-top: var(--MI-divider);
}

.rn {
	margin-left: 4px;
	font-style: oblique;
	color: var(--MI_THEME-renote);
}

@include community.noteBody;

@container (max-width: 580px) {
	.root { font-size: 0.95em; }
}

@container (max-width: 500px) {
	.root { font-size: 0.9em; }
}

.tabs {
	border-top: var(--MI-divider);
	border-bottom: var(--MI-divider);
	display: flex;
	justify-content: center;
}

.tab {
	padding: 14px 0;
	color: var(--MI_THEME-fg);
}

.tabActive {
	--MI-tabUnderlineOpacity: 1;
}

.tab_renotes {
	padding: var(--MI-cardPadding);
}

.tab_reactions {
	padding: var(--MI-cardPadding);
}

.reactionTabs {
	display: flex;
	row-gap: 8px;
	flex-wrap: wrap;
	margin-bottom: 8px;
}

.reactionTab {
	padding: 4px 0;
}

.reactionTabActive {
	--MI-tabUnderlineOpacity: 1;
}

@container (max-width: 500px) {
	.root {
		font-size: 0.9em;
	}
}

@container (max-width: 300px) {
	.root {
		font-size: 0.825em;
	}

}

.muted {
	padding: 8px;
	text-align: center;
	color: var(--MI_THEME-fgTransparentWeak);
}

.deleted {
	display: flex;
	align-items: center;
	justify-content: center;
	flex-wrap: wrap;
	gap: 8px 16px;
	padding: 10px 16px;
	margin: 6px var(--MI-cardPadding) 12px;
	background-image: repeating-linear-gradient(135deg, transparent, transparent 10px, color-mix(in srgb, var(--MI_THEME-fg) 5%, transparent) 10px, color-mix(in srgb, var(--MI_THEME-fg) 5%, transparent) 14px);
	border-radius: var(--MI-radius);
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 0.9em;
	line-height: 1.5;
	text-align: center;
}

.deletedRenoteAction {
	display: inline-flex;
	align-items: center;
	gap: 4px;
	min-height: 28px;
	color: inherit;
	font-size: inherit;
	white-space: nowrap;

	&:hover,
	&:focus-visible {
		color: var(--MI_THEME-error);
	}
}
</style>
