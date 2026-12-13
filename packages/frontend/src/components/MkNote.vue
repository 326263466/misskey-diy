<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div
	v-if="!blocked && !isDeleted && !hardMuted && !hideByPlugin && muted === false"
	ref="rootEl"
	v-hotkey="keymap"
	:class="[$style.root, { [$style.plain]: plain, [$style.showActionsOnlyHover]: prefer.s.showNoteActionsOnlyHover, [$style.skipRender]: prefer.s.skipNoteRender }]"
	:style="appearNote.channel ? { '--MI-channelColor': appearNote.channel.color } : undefined"
	tabindex="0"
	@keydown.enter.self.exact.prevent="openDetails"
>
	<div v-if="showReplyTo && appearNote.replyId && !renoteCollapsed" :class="$style.replyThreadItem">
		<MkNote
			v-if="appearNote.reply"
			:note="appearNote.reply"
			:showReplyTo="false"
			:withThreadLine="true"
			:threadAuthor="threadAuthor"
			:mock="mock"
			:withHardMute="withHardMute"
			:plain="plain"
			:class="$style.replyThreadNote"
		/>
		<div v-else :class="$style.deletedReply">{{ getDeletedText(null) }}</div>
	</div>
	<div v-if="pinned" :class="$style.tip"><i class="ti ti-pin"></i> {{ i18n.ts.pinnedNote }}</div>
	<div v-if="isRenote" :class="$style.renote">
		<i class="ti ti-repeat" :class="$style.renoteIcon"></i>
		<span :class="$style.renoteText">
			<MkUserNameGroup :user="note.user">
				<span v-if="isMyRenote" :class="$style.renoteUserName">{{ i18n.ts.you }}</span>
				<MkUserName v-else :class="$style.renoteUserName" :user="note.user"/>
			</MkUserNameGroup>
			<span>{{ i18n.ts.renoted }}</span>
		</span>
		<div :class="$style.renoteInfo">
			<button ref="renoteTime" type="button" class="_button" :class="$style.renoteTime" :aria-label="i18n.ts.renoteDetails" aria-haspopup="menu" :aria-expanded="isPopupMenuOpen(renoteTime)" @click.stop="showRenoteMenu()">
				<i class="ti ti-dots" aria-hidden="true"></i><MkTime :time="note.createdAt"/>
			</button>
			<span v-if="note.visibility !== 'public'" :title="i18n.ts._visibility[note.visibility]">
				<i v-if="note.visibility === 'home'" class="ti ti-home"></i>
				<i v-else-if="note.visibility === 'followers'" class="ti ti-lock"></i>
				<i v-else-if="note.visibility === 'specified'" ref="specified" class="ti ti-mail"></i>
			</span>
			<span v-if="note.channel" :title="note.channel.name"><i :class="navigationIcons.channels"></i></span>
		</div>
	</div>
	<div v-if="isRenoteTargetDeleted" :class="$style.deleted">
		<span>{{ getDeletedRenoteText(renoteTargetDeletedBy) }}</span>
		<button v-if="isMyRenote" type="button" class="_textButton" :class="$style.deletedRenoteAction" @click.stop="deleteRenote()">
			<i class="ti ti-trash" aria-hidden="true"></i>
			<span>{{ i18n.ts.unrenote }}</span>
		</button>
	</div>
	<div v-else-if="renoteCollapsed" :class="[$style.article, $style.collapsedRenoteTarget]">
		<MkAvatar :class="[$style.avatar, withThreadLine ? $style.threadLineAvatar : null]" :user="appearNote.user" :link="!mock" :preview="!mock"/>
		<Mfm :text="getNoteSummary(appearNote)" :plain="true" :nowrap="true" :author="appearNote.user" :nyaize="'respect'" :class="$style.collapsedRenoteTargetText" @click="renoteCollapsed = false"/>
	</div>
	<article v-else ref="viewEl" :class="[$style.article, { [$style.linked]: !mock }]" @click="onBodyClick" @contextmenu.stop="onContextmenu">
		<MkAvatar :class="[$style.avatar, prefer.s.useStickyIcons ? $style.useSticky : null, withThreadLine ? $style.threadLineAvatar : null]" :user="appearNote.user" :link="!mock" :preview="!mock"/>
		<div :class="$style.main">
			<div :class="$style.headerRow">
				<MkNoteHeader :note="appearNote" :class="$style.header"/>
				<button ref="menuButton" type="button" :class="$style.headerMenuButton" class="_button" :aria-label="i18n.ts.more" aria-haspopup="menu" :aria-expanded="isPopupMenuOpen(menuButton)" @click.stop="showMenu()">
					<i class="ti ti-dots" aria-hidden="true"></i>
				</button>
			</div>
			<MkInstanceTicker v-if="showTicker" :host="appearNote.user.host" :instance="appearNote.user.instance"/>
			<div style="container-type: inline-size; margin-top: 4px;">
				<div :class="{ [$style.contentCollapsed]: isLong && collapsed }">
					<div :class="$style.content">
						<div :class="$style.text" data-search-highlight>
							<span v-if="appearNote.isHidden" :class="$style.hiddenContent">
								<span :class="$style.hiddenContentTitle"><i class="ti ti-lock" aria-hidden="true"></i>{{ i18n.ts.invisibleNote }}</span>
								<span :class="$style.hiddenContentDivider" aria-hidden="true"></span>
							</span>
							<i v-if="appearNote.replyId && !showReplyTo" class="ti ti-corner-up-left" :class="$style.replyIcon" role="img" :aria-label="i18n.ts.reply"></i>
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
							<div v-if="translating || translation" :class="$style.translation">
								<MkLoading v-if="translating" mini/>
								<div v-else-if="translation">
									<b>{{ i18n.tsx.translatedFrom({ x: translation.sourceLang }) }}: </b>
									<Mfm :text="translation.text" :author="appearNote.user" :nyaize="'respect'" :emojiUrls="appearNote.emojis" class="_selectable"/>
								</div>
							</div>
						</div>
						<div v-if="appearNote.files && appearNote.files.length > 0" data-note-interactive>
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
						<div v-if="isEnabledUrlPreview" data-note-interactive>
							<MkUrlPreview v-for="url in urls" :key="url" :url="url" :compact="true" :detail="false" :class="$style.urlPreview"/>
						</div>
						<div v-if="appearNote.renoteId && !(showReplyTo && appearNote.renoteId === appearNote.replyId)" :class="$style.quote" data-note-interactive><MkNoteSimple :note="appearNote?.renote ?? null" :class="$style.quoteNote"/></div>
					</div>
				</div>
				<button v-if="isLong && collapsed" :class="$style.collapsed" class="_button" @click="collapsed = false">
					<span class="_textAction" :class="$style.collapsedLabel">{{ i18n.ts.showMore }}<i class="ti ti-arrow-right" aria-hidden="true"></i></span>
				</button>
				<button v-else-if="isLong && !collapsed" :class="$style.showLess" class="_button" @click="collapsed = true">
					<span class="_textAction" :class="$style.showLessLabel">{{ i18n.ts.showLess }}<i class="ti ti-arrow-right" aria-hidden="true"></i></span>
				</button>
			</div>
			<MkReactionsViewer
				v-if="appearNote.reactionAcceptance !== 'likeOnly'"
				:reactions="emojiReactions"
				:reactionEmojis="$reactionNote.reactionEmojis"
				:myReactions="myEmojiReactions"
				:noteId="reactionNote.id"
				canAdd
				@add="handleToggleReact"
				@mockUpdateMyReaction="emitUpdReaction"
			>
			</MkReactionsViewer>
			<div :class="$style.tagsAndLikeRow">
				<MkNoteTags :tags="topics.tags"/>
				<MkLikeSummary :noteId="appearNote.id" :count="$appearNote.likeCount" :users="$appearNote.likeUsers"/>
			</div>
			<footer :class="[$style.footer, { [$style.footerAnimated]: prefer.s.animation }]">
				<div :class="$style.footerButtonSlot">
					<button v-tooltip.icon="i18n.ts.reply" :class="$style.footerButton" class="_button" :aria-label="i18n.ts.reply" @click.stop="openComments">
						<i class="ti ti-message-circle"></i>
						<MkRollingNumber :class="$style.footerButtonCount" :value="$appearNote.repliesCount ?? 0"/>
					</button>
				</div>
				<div :class="$style.footerButtonSlot">
					<button
						v-if="canRenote"
						ref="renoteButton"
						v-tooltip.icon="i18n.ts.renote"
						:class="[$style.footerButton, { [$style.renoted]: isRenotedByMe }]"
						class="_button"
						:aria-label="i18n.ts.renote"
						aria-haspopup="menu"
						:aria-expanded="isPopupMenuOpen(renoteButton)"
						@click.stop="renote()"
						@keydown.enter.stop
					>
						<i class="ti ti-repeat"></i>
						<MkRollingNumber :class="$style.footerButtonCount" :value="displayedRenoteCount ?? 0"/>
					</button>
					<button v-else v-tooltip="i18n.ts.renote" :class="$style.footerButton" class="_button" :aria-label="i18n.ts.renote" disabled>
						<i class="ti ti-ban"></i>
						<MkRollingNumber :class="$style.footerButtonCount" :value="displayedRenoteCount ?? 0"/>
					</button>
				</div>
				<div :class="$style.footerButtonSlot">
					<button v-tooltip.icon="$appearNote.isLiked ? i18n.ts.unlike : i18n.ts.like" :class="[$style.footerButton, { [$style.liked]: $appearNote.isLiked }]" class="_button" :aria-label="$appearNote.isLiked ? i18n.ts.unlike : i18n.ts.like" :aria-pressed="$appearNote.isLiked" :disabled="liking" @click.stop="toggleLike">
						<i :class="$appearNote.isLiked ? 'ti ti-heart-filled' : 'ti ti-heart'"></i>
						<MkRollingNumber :class="$style.footerButtonCount" :value="$appearNote.likeCount ?? 0"/>
					</button>
				</div>
				<div :class="$style.footerButtonSlot">
					<span v-tooltip.icon="i18n.ts.viewsCount" :class="$style.footerButton">
						<i class="ti ti-eye" role="img" :aria-label="i18n.ts.viewsCount"></i>
						<MkRollingNumber :class="$style.footerButtonCount" :value="$appearNote.viewsCount ?? 0"/>
					</span>
				</div>
				<div :class="$style.footerIconActions">
					<button v-if="prefer.s.showClipButtonInNoteFooter" ref="clipButton" v-tooltip="i18n.ts.clip" :class="$style.footerButton" class="_button" :aria-label="i18n.ts.clip" aria-haspopup="menu" :aria-expanded="isPopupMenuOpen(clipButton)" @click.stop="clip()">
						<i class="ti ti-paperclip"></i>
					</button>
					<button ref="reactButton" v-tooltip="appearNote.reactionAcceptance === 'likeOnly' && myEmojiReaction ? i18n.ts.cancel : i18n.ts._chat.addReaction" class="_button" :class="$style.footerButton" :aria-label="appearNote.reactionAcceptance === 'likeOnly' && myEmojiReaction ? i18n.ts.cancel : i18n.ts._chat.addReaction" @click.stop="handleToggleReact()">
						<i v-if="appearNote.reactionAcceptance === 'likeOnly' && myEmojiReaction != null" class="ti ti-heart-filled" style="color: var(--MI_THEME-love);"></i>
						<i v-else-if="appearNote.reactionAcceptance === 'likeOnly'" class="ti ti-heart"></i>
						<i v-else class="ti ti-mood-happy"></i>
						<MkRollingNumber v-if="appearNote.reactionAcceptance === 'likeOnly' || prefer.s.showReactionsCount" :class="$style.footerButtonCount" :value="emojiReactionCount"/>
					</button>
					<button v-tooltip="i18n.ts.share" :class="$style.footerButton" class="_button" :aria-label="i18n.ts.share" @click.stop="share()">
						<i :class="navigationIcons.share" aria-hidden="true"></i>
					</button>
				</div>
			</footer>
		</div>
	</article>
</div>
<div v-else-if="!blocked && isDeleted && !hideByPlugin" :class="$style.deleted">
	<span>{{ getDeletedText(deletedBy) }}</span>
</div>
<div v-else-if="!blocked && !isDeleted && !hardMuted && !hideByPlugin" :class="$style.muted" @click="muted = false">
	<I18n v-if="muted === 'sensitiveMute'" :src="i18n.ts.userSaysSomethingSensitive" tag="small">
		<template #name>
			<MkA v-user-preview="appearNote.userId" :to="userPage(appearNote.user)">
				<MkUserName :user="appearNote.user"/>
			</MkA>
		</template>
	</I18n>
	<I18n v-else-if="showSoftWordMutedWord !== true" :src="i18n.ts.userSaysSomething" tag="small">
		<template #name>
			<MkA v-user-preview="appearNote.userId" :to="userPage(appearNote.user)">
				<MkUserName :user="appearNote.user"/>
			</MkA>
		</template>
	</I18n>
	<I18n v-else :src="i18n.ts.userSaysSomethingAbout" tag="small">
		<template #name>
			<MkA v-user-preview="appearNote.userId" :to="userPage(appearNote.user)">
				<MkUserName :user="appearNote.user"/>
			</MkA>
		</template>
		<template #word>
			{{ Array.isArray(muted) ? muted.map(words => Array.isArray(words) ? words.join() : words).slice(0, 3).join(' ') : muted }}
		</template>
	</I18n>
</div>
<div v-else>
</div>
</template>

<script lang="ts" setup>
import { inject, ref, useTemplateRef, provide, computed, watch, onActivated, onDeactivated } from 'vue';
import type { Ref } from 'vue';
import * as Misskey from 'misskey-js';
import { useNote } from '@/composables/use-note.js';
import { isPopupMenuOpen } from '@/composables/use-popup-menu-anchor.js';
import { prefer } from '@/preferences.js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { getMyReactions, isEmojiReaction } from '@/utility/normalize-reaction.js';
import { userPage } from '@@/js/user.js';
import { getNoteSummary } from '@/utility/get-note-summary.js';
import { getNoteDisplayNodes, getNoteThreadAuthor } from '@/utility/note-display.js';
import { isEnabledUrlPreview } from '@/utility/url-preview.js';
import { focusPrev, focusNext } from '@/utility/focus.js';
import { DI } from '@/di.js';
import type { Keymap } from '@/utility/hotkey.js';

// コンポーネント外部の依存関係
import MkNoteHeader from '@/components/MkNoteHeader.vue';
import MkUserNameGroup from '@/components/MkUserNameGroup.vue';
import MkNoteSimple from '@/components/MkNoteSimple.vue';
import MkReactionsViewer from '@/components/MkReactionsViewer.vue';
import MkMediaList from '@/components/MkMediaList.vue';
import MkPoll from '@/components/MkPoll.vue';
import MkRedPacket from '@/components/MkRedPacket.vue';
import MkUrlPreview from '@/components/MkUrlPreview.vue';
import MkInstanceTicker from '@/components/MkInstanceTicker.vue';
import MkRollingNumber from '@/components/MkRollingNumber.vue';
import MkLikeSummary from '@/components/MkLikeSummary.vue';
import MkNoteTags from '@/components/MkNoteTags.vue';
import { shouldCollapsed } from '@@/js/collapsed.js';
import { getNoteTopics } from '@/utility/note-topics.js';
import { getDeletedRenoteText, getDeletedText } from '@/utility/deleted-note.js';
import { useRouter } from '@/router.js';

const props = withDefaults(defineProps<{
	note: Misskey.entities.Note;
	pinned?: boolean;
	mock?: boolean;
	withHardMute?: boolean;
	showReplyTo?: boolean;
	withThreadLine?: boolean;
	threadAuthor?: Misskey.entities.UserLite | null;
	plain?: boolean;
}>(), {
	mock: false,
	showReplyTo: true,
	withThreadLine: false,
	threadAuthor: null,
	plain: false,
});

const emit = defineEmits<{
	(ev: 'reaction', emoji: string): void;
	(ev: 'removeReaction', emoji: string): void;
}>();

provide(DI.mock, props.mock);

// 周辺コンテキストのインジェクト
const inTimeline = inject<boolean>('inTimeline', false);
const tl_withSensitive = inject<Ref<boolean>>('tl_withSensitive', ref(true));
const inChannel = inject(DI.inChannel, null);
const currentClip = inject<Ref<Misskey.entities.Clip> | null>('currentClip', null);
const currentAntenna = inject<Ref<Misskey.entities.Antenna | null> | null>('currentAntenna', null);

// Template Refsの定義
const rootEl = useTemplateRef('rootEl');
const viewEl = useTemplateRef('viewEl');
const menuButton = useTemplateRef('menuButton');
const renoteButton = useTemplateRef('renoteButton');
const renoteTime = useTemplateRef('renoteTime');
const reactButton = useTemplateRef('reactButton');
const clipButton = useTemplateRef('clipButton');
const galleryEl = useTemplateRef('galleryEl');

// コンポーサブルの呼び出し
const {
	note,
	appearNote,
	$appearNote,
	reactionNote,
	$reactionNote,
	hideByPlugin,
	isRenote,
	isDeleted,
	deletedBy,
	translating,
	translation,
	muted,
	hardMuted,
	blocked,
	isMyRenote,
	isRenotedByMe,
	isRenoteTargetDeleted,
	renoteTargetDeletedBy,
	displayedRenoteCount,
	renoteCollapsed,
	parsed,
	urls,
	showTicker,
	canRenote,

	renote,
	showRenoteMenu,
	deleteRenote,
	react,
	reactViaMfmEmoji,
	toggleReact,
	onContextmenu,
	showMenu,
	clip,
	share,
	liking,
	toggleLike,
	blur,
} = useNote(props, {
	rootEl,
	viewEl,
	menuButton,
	renoteButton,
	renoteTime,
	reactButton,
	clipButton,
}, {
	inTimeline,
	tl_withSensitive,
	inChannel,
	currentClip,
	currentAntenna,
});

// provide
provide(DI.mfmEmojiReactCallback, reactViaMfmEmoji);

// MkNote固有
const threadAuthor = computed(() => props.threadAuthor ?? getNoteThreadAuthor(appearNote));
const topics = computed(() => getNoteTopics(appearNote, getNoteDisplayNodes(appearNote, threadAuthor.value, parsed.value)));
const displayNodes = computed(() => topics.value.nodes);
const showSoftWordMutedWord = computed(() => prefer.s.showSoftWordMutedWord);
const isLong = computed(() => shouldCollapsed(appearNote, urls.value ?? []));
const collapsed = ref(isLong.value);
watch(isLong, long => {
	if (!long) collapsed.value = false;
});

function handleToggleReact(event?: MouseEvent) {
	toggleReact((reaction) => {
		if (getMyReactions($reactionNote).includes(reaction)) {
			emit('removeReaction', reaction);
			$reactionNote.myReactions = getMyReactions($reactionNote).filter(item => item !== reaction);
			$reactionNote.reactions[reaction] = Math.max(0, ($reactionNote.reactions[reaction] ?? 0) - 1);
			$reactionNote.reactionCount = Math.max(0, $reactionNote.reactionCount - 1);
		} else {
			emit('reaction', reaction);
			$reactionNote.reactions[reaction] = ($reactionNote.reactions[reaction] ?? 0) + 1;
			$reactionNote.reactionCount++;
			$reactionNote.myReactions = [...getMyReactions($reactionNote), reaction];
		}
	}, event?.currentTarget instanceof HTMLElement ? event.currentTarget : undefined);
}

function emitUpdReaction(emoji: string, delta: number) {
	if (delta < 0) {
		emit('removeReaction', emoji);
	} else if (delta > 0) {
		emit('reaction', emoji);
	}
}

const pageActive = inject(DI.pageActive, ref(true));
const activated = ref(true);
const router = useRouter();

function openDetails(event?: KeyboardEvent): void {
	if (props.mock || !pageActive.value || !activated.value || isDeleted.value || event?.repeat) return;
	if (isRenoteTargetDeleted.value) return;
	router.pushByPath(`/notes/${appearNote.id}`);
}

function onBodyClick(event: MouseEvent): void {
	if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
	if (window.getSelection()?.toString()) return;
	const target = event.target;
	if (!(target instanceof Element)) return;
	const interactive = target.closest('a, button, input, textarea, select, label, summary, video, audio, iframe, canvas, img, span[alt], [contenteditable], [role="button"], [role="link"], [role="checkbox"], [role="switch"], [tabindex], [data-note-interactive], ._button');
	if (interactive && interactive !== rootEl.value) return;
	event.stopPropagation();
	openDetails();
}

onActivated(() => { activated.value = true; });
onDeactivated(() => { activated.value = false; });

function openComments(): void {
	if (props.mock || !pageActive.value || !activated.value || isDeleted.value || isRenoteTargetDeleted.value) return;
	router.pushByPath(`/notes/${appearNote.id}#reply`, 'forcePage');
}

// キーボードショートカットマップ
const keymap = {
	'r': () => {
		if (renoteCollapsed.value) return;
		openComments();
	},
	'e|a|plus': () => {
		if (renoteCollapsed.value) return;
		react();
	},
	'q': () => {
		if (renoteCollapsed.value) return;
		renote();
	},
	'm': () => {
		if (renoteCollapsed.value) return;
		showMenu();
	},
	'c': () => {
		if (renoteCollapsed.value) return;
		if (!prefer.s.showClipButtonInNoteFooter) return;
		clip();
	},
	'o': () => {
		if (renoteCollapsed.value) return;
		galleryEl.value?.openGallery();
	},
	'v': () => {
		if (renoteCollapsed.value) {
			renoteCollapsed.value = false;
		} else if (isLong.value) {
			collapsed.value = !collapsed.value;
		}
	},
	'esc': {
		allowRepeat: true,
		callback: () => blur(),
	},
	'up|k|shift+tab': {
		allowRepeat: true,
		callback: () => focusPrev(rootEl.value),
	},
	'down|j|tab': {
		allowRepeat: true,
		callback: () => focusNext(rootEl.value),
	},
} as const satisfies Keymap;
const emojiReactions = computed(() => Object.fromEntries(Object.entries($reactionNote.reactions).filter(([reaction]) => isEmojiReaction(reaction))));
const emojiReactionCount = computed(() => Object.values(emojiReactions.value).reduce((sum, count) => sum + count, 0));
const myEmojiReactions = computed(() => getMyReactions($reactionNote));
const myEmojiReaction = computed(() => myEmojiReactions.value.at(-1) ?? null);
</script>

<style lang="scss" module>
@use "../styles/community.scss";

.linked { cursor: pointer; }

.root {
	--note-menu-button-width: 1.8em;
	position: relative;
	font-size: 1.05em;
	border-radius: var(--MI-cardRadius);
	overflow: clip;
	contain: content;
	-webkit-tap-highlight-color: transparent;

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

	.footer {
		position: relative;
		z-index: 1;
	}

	@media (hover: hover) and (pointer: fine) {
		&.showActionsOnlyHover {
			.footer {
				visibility: hidden;
				position: absolute;
				top: 12px;
				inset-inline-end: calc(var(--MI-notePaddingInline, var(--MI-cardPadding)) + var(--note-menu-button-width) + 4px);
				width: auto;
				justify-content: flex-start;
				padding: 0 4px;
				margin-bottom: 0 !important;
				background: var(--MI_THEME-popup);
				border-radius: 8px;
				box-shadow: 0px 4px 32px var(--MI_THEME-shadow);
				// 悬浮工具条按内容收缩宽度，不能作为尺寸容器
				container-type: normal;
			}

			.footerButtonSlot {
				flex: 0 0 auto;
			}

			.footerButton {
				font-size: 90%;
			}
		}

		&.showActionsOnlyHover:is(:hover, :focus-visible, :has(:focus-visible)) > .article > .main > .footer,
		&.showActionsOnlyHover .footer:has([aria-expanded='true']) {
			visibility: visible;
		}
	}
}

.skipRender {
	// 记住已绘制的高度，避免进入动画结束后退回估算高度。
	content-visibility: auto;
	contain-intrinsic-size: 0 auto 150px;
}

.tip {
	display: flex;
	align-items: center;
	padding: var(--MI-note-padding-top, var(--MI-cardPadding)) var(--MI-notePaddingInline, var(--MI-cardPadding)) 8px;
	line-height: 24px;
	font-size: 90%;
	white-space: pre;
	color: #d28a3f;
}

.tip + .article {
	padding-top: 8px;
}

.replyThreadItem {
	position: relative;

	&::after {
		content: "";
		position: absolute;
		z-index: 1;
		top: 100%;
		left: calc(var(--MI-notePaddingInline, var(--MI-cardPadding)) + 20px);
		width: 1px;
		height: 4px;
		border-radius: 999px;
		background: var(--MI_THEME-divider); // divider-exempt: thread connector line
		transform: translateX(-50%);
		pointer-events: none;
	}

	~ .article {
		padding-top: 10px;
	}

	~ .tip,
	~ .renote {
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
	position: relative;
	z-index: 2;
	padding: var(--MI-cardPadding) var(--MI-notePaddingInline, var(--MI-cardPadding)) 10px;
	text-align: center;
	color: var(--MI_THEME-fgTransparentWeak);
}

.renote {
	position: relative;
	display: flex;
	align-items: center;
	gap: var(--MI-userIdentityGap);
	padding: var(--MI-note-padding-top, var(--MI-cardPadding)) var(--MI-notePaddingInline, var(--MI-cardPadding)) 0;
	line-height: 20px;
	font-size: 0.9em;
	white-space: pre;
	color: var(--MI_THEME-fgTransparentWeak);

	& + .article {
		padding-top: 4px;
	}
}

.renoteText {
	display: flex;
	align-items: center;
	gap: var(--MI-userIdentityGap);
	min-width: 0;
	overflow: hidden;
	flex-shrink: 1;
	text-overflow: ellipsis;
	white-space: nowrap;
	color: inherit;
}

.renoteIcon {
	flex-shrink: 0;
}

.renoteUserName {
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	color: inherit;
}

.renoteInfo {
	display: flex;
	align-items: center;
	gap: var(--MI-userIdentityGap);
	margin-inline-start: auto;
	font-size: calc(1em - 1px);
}

.renoteTime {
	display: inline-flex;
	align-items: center;
	gap: 4px;
	color: inherit;
}

.collapsedRenoteTarget {
	align-items: center;
}

.collapsedRenoteTargetText {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	font-size: 90%;
	color: var(--MI_THEME-fgTransparentWeak);
	cursor: pointer;

	&:hover {
		text-decoration: underline;
	}
}

.article {
	position: relative;
	display: grid;
	grid-template-columns: auto minmax(0, 1fr);
	column-gap: 8px;
	padding: var(--MI-note-padding-top, var(--MI-cardPadding)) var(--MI-notePaddingInline, var(--MI-cardPadding)) var(--MI-note-padding-bottom, var(--MI-cardPadding));
}

.root.plain {
	--MI-notePaddingInline: 0px;
	--MI-note-padding-top: 0px;
	--MI-note-padding-bottom: 0px;
	border-radius: 0;
}

.avatar {
	display: block !important;
	width: 40px;
	height: 40px;

	&.useSticky {
		position: sticky !important;
		top: calc(var(--MI-note-padding-top, var(--MI-cardPadding)) + var(--MI-stickyTop, 0px));
	}
}

.threadLineAvatar::after {
	content: "";
	position: absolute;
	top: calc(100% + 6px);
	left: 50%;
	width: 1px;
	height: 100vh;
	border-radius: 999px;
	background: var(--MI_THEME-divider); // divider-exempt: thread connector line
	transform: translateX(-50%);
	pointer-events: none;
}

.main {
	min-width: 0;
}

.headerRow {
	display: flex;
	align-items: flex-start;
}

.header {
	flex: 1;
	min-width: 0;
}

.headerMenuButton {
	flex-shrink: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	inline-size: var(--note-menu-button-width);
	height: 1.3em;
	margin-inline-start: 8px;
	padding: 0 4px;
	color: var(--MI_THEME-fgTransparentWeak);

	&:hover {
		color: var(--MI_THEME-fgHighlighted);
	}
}

@media (hover: hover) and (pointer: fine) {
	.headerMenuButton:not([aria-expanded='true']) {
		opacity: 0;
	}

	.root:is(:hover, :focus-visible, :has(:focus-visible)) > .article > .main > .headerRow > .headerMenuButton {
		opacity: 1;
	}
}

.showLess {
	width: 100%;
	margin-top: 4px;
	position: sticky;
	bottom: calc(var(--MI-stickyBottom, 0px) + 14px);
}

.showLessLabel {
	display: inline-block;
	background: var(--MI_THEME-popup);
	padding: 6px 10px;
	font-size: 0.8em;
	border-radius: 999px;
	box-shadow: 0 2px 6px rgb(0 0 0 / 20%);
}

.contentCollapsed {
	max-height: 9em;
	overflow: clip;
}

.content {
	display: flow-root;
}

// 截断处直接切开，不叠渐变遮罩；按钮放在正文下方
.collapsed {
	display: block;
	width: 100%;
	margin-top: 8px;
	text-align: left;
}

.collapsedLabel {
	display: inline-block;
	color: var(--MI_THEME-accent);
	font-size: 0.8em;
}

.text {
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

.replyIcon {
	color: var(--MI_THEME-accent);
	margin-right: 0.5em;
}

@include community.noteBody;
@include community.noteActions;

@container (max-width: 580px) {
	.root {
		font-size: 0.95em;
	}

}

@container (max-width: 500px) {
	.root {
		font-size: 0.9em;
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
	margin: 6px var(--MI-notePaddingInline, var(--MI-cardPadding)) 12px;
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
