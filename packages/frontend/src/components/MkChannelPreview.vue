<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<article v-if="directory" class="_panel" :class="$style.directory" :style="{ '--channel-accent': channel.color || 'var(--MI_THEME-accent)' }">
	<component :is="preview ? 'div' : 'MkA'" :to="preview ? undefined : `/channels/${channel.id}`" :class="$style.sleeve">
		<div :class="$style.identity">
			<h2 :class="$style.channelName">
				<span :class="$style.titleText"><Mfm :text="channel.name" :plain="true" :nowrap="true"/></span>
				<span v-if="hasUnread" :class="$style.unread" role="img" :title="i18n.ts.newNoteRecived" :aria-label="i18n.ts.newNoteRecived"></span>
				<i v-if="$i != null && $i.id === channel.userId" class="ti ti-user-star" :class="$style.owner" :title="i18n.ts.youAreAdmin" role="img" :aria-label="i18n.ts.youAreAdmin"></i>
				<MkChannelTypeBadge :type="channel.listingType" corner :class="$style.directoryBadge"/>
			</h2>
			<p v-if="channel.description?.trim()" :class="$style.introduction"><Mfm :text="channel.description" :plain="true" :nowrap="true"/></p>
		</div>
	</component>
	<div :class="$style.artwork" aria-hidden="true">
		<div :class="$style.disc">
			<div :class="$style.discLabel">
				<img v-if="channel.bannerUrl && !concealPreview" :src="channel.bannerUrl" alt="" loading="lazy" decoding="async"/>
				<i v-else :class="navigationIcons.channels"></i>
			</div>
		</div>
	</div>
	<footer :class="$style.footer">
		<div :class="$style.facts">
			<span>{{ i18n.tsx._channel.usersCount({ n: channel.usersCount }) }}</span>
			<span>{{ i18n.tsx._channel.notesCount({ n: channel.notesCount }) }}</span>
			<span v-if="channel.isSensitive">{{ i18n.ts.sensitive }}</span>
			<span v-if="channel.isMuting">{{ i18n.ts.muted }}</span>
			<span v-if="channel.isArchived">{{ i18n.ts.archived }}</span>
		</div>
		<MkChannelFollowButton v-if="$i && !preview" :channel="channel"/>
	</footer>
</article>
<component :is="preview ? 'div' : 'MkA'" v-else :to="preview ? undefined : `/channels/${channel.id}`" class="eftoefju">
	<div class="thumb">
		<img v-if="channel.bannerUrl" :src="channel.bannerUrl" alt=""/>
		<i v-else :class="navigationIcons.channels" aria-hidden="true"></i>
	</div>
	<div class="body">
		<div class="name">
			<span
				v-if="hasUnread"
				class="unread"
				role="img"
				:title="i18n.ts.newNoteRecived"
				:aria-label="i18n.ts.newNoteRecived"
			></span>
			<span class="nameText"><Mfm :text="channel.name" :plain="true" :nowrap="true"/></span>
			<MkChannelTypeBadge :type="channel.listingType"/>
			<span v-if="channel.isSensitive" class="chip warn">{{ i18n.ts.sensitive }}</span>
			<span v-if="channel.isArchived" class="chip"><i class="ti ti-archive"></i>{{ i18n.ts.archived }}</span>
			<span v-if="$i != null && $i.id === channel.userId" class="chip admin" :title="i18n.ts.youAreAdmin"><i class="ti ti-user-star"></i></span>
		</div>
		<p v-if="channel.description" class="description"><Mfm :text="channel.description" :plain="true"/></p>
		<div class="meta">
			<span>{{ i18n.tsx._channel.usersCount({ n: channel.usersCount }) }}</span>
			<span>{{ i18n.tsx._channel.notesCount({ n: channel.notesCount }) }}</span>
			<span v-if="channel.lastNotedAt" class="updatedAt"><MkTime :time="channel.lastNotedAt"/></span>
		</div>
	</div>
	<span v-if="!preview" class="arrow" aria-hidden="true"><i class="ti ti-chevron-right"></i></span>
</component>
</template>

<script lang="ts" setup>
import { computed, onActivated, ref, watch } from 'vue';
import type * as Misskey from 'misskey-js';
import MkChannelFollowButton from '@/components/MkChannelFollowButton.vue';
import MkChannelTypeBadge from '@/components/MkChannelTypeBadge.vue';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { miLocalStorage } from '@/local-storage.js';

const props = defineProps<{
	channel: Misskey.entities.Channel;
	preview?: boolean;
	directory?: boolean;
}>();

const concealPreview = computed(() => props.channel.isSensitive || props.channel.isMuting || !props.channel.canRead);
const subscribed = computed(() => !props.preview && (props.channel.isFavorited === true || props.channel.isFollowing === true));
const lastNotedAt = computed(() => props.channel.lastNotedAt ? Date.parse(props.channel.lastNotedAt) : null);

const lastReadedAt = ref<number | null>(null);

// 阅读时间由频道页写入；列表页被 KeepAlive 缓存，重新显示时要再读一次。
function sync() {
	const id = props.channel.id;
	let readAt: number | null = miLocalStorage.getItemAsJson(`channelLastReadedAt:${id}`) ?? null;
	// 本机没有阅读记录时以当前最新帖为起点，否则换设备或清缓存后所有订阅频道都会显示未读。
	if (readAt == null && subscribed.value) {
		readAt = lastNotedAt.value ?? 0;
		miLocalStorage.setItemAsJson(`channelLastReadedAt:${id}`, readAt);
	}
	lastReadedAt.value = readAt;
}

watch(() => props.channel.id, sync, { immediate: true });
onActivated(sync);

const hasUnread = computed(() => subscribed.value && lastNotedAt.value != null && lastReadedAt.value != null && lastNotedAt.value > lastReadedAt.value);

</script>

<style lang="scss" scoped>
// 轻量目录卡片：封面、名称与统计保持一眼可扫，不在行间堆叠装饰。
.eftoefju {
	display: flex;
	align-items: flex-start;
	gap: 14px;
	width: 100%;
	min-width: 0;
	padding: var(--MI-cardPadding);
	box-sizing: border-box;
	position: relative;
	border: 1px solid color-mix(in srgb, var(--MI_THEME-fg) 8%, transparent);
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-fg);
	text-decoration: none;
	transition:
		background-color .18s ease,
		border-color .18s ease,
		box-shadow .18s ease;

	&:hover {
		text-decoration: none;
		background: var(--MI_THEME-panelHighlight);
		border-color: color-mix(in srgb, var(--MI_THEME-accent) 28%, var(--MI_THEME-fg) 8%);
		box-shadow: 0 4px 16px color-mix(in srgb, var(--MI_THEME-shadow) 35%, transparent);

		.arrow {
			color: var(--MI_THEME-accent);
			opacity: 1;
		}
	}

	&:active {
		background: color-mix(in srgb, var(--MI_THEME-panelHighlight) 72%, var(--MI_THEME-panel));
	}

	&:focus {
		outline: none;
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: 2px;
	}
}

.thumb {
	flex-shrink: 0;
	width: 64px;
	height: 64px;
	border-radius: var(--MI-radius);
	overflow: hidden;
	display: grid;
	place-items: center;
	background: color-mix(in srgb, var(--MI_THEME-accent) 12%, var(--MI_THEME-panelHighlight));
	color: var(--MI_THEME-accent);
	box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--MI_THEME-fg) 7%, transparent);

	> img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	> i {
		font-size: 24px;
	}
}

.body {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 5px;
}

.name {
	display: flex;
	align-items: center;
	gap: 6px;
	min-width: 0;
	flex-wrap: wrap;
	font-size: 1.02em;
	font-weight: 650;
	line-height: 1.35;

	> .nameText {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
}

.chip {
	flex-shrink: 0;
	display: inline-flex;
	align-items: center;
	gap: var(--MI-iconTextGap);
	padding: 1px 6px;
	border-radius: 6px;
	font-size: 0.76em;
	font-weight: 600;
	color: var(--MI_THEME-fgTransparent);
	background: var(--MI_THEME-panelHighlight);

	&.warn {
		color: var(--MI_THEME-warn);
	}

	&.admin {
		color: var(--MI_THEME-warn);
	}
}

.description {
	margin: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	font-size: 0.88em;
	line-height: 1.5;
	color: var(--MI_THEME-fgTransparent);
}

.meta {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 4px 10px;
	font-size: 0.78em;
	line-height: 1.45;
	color: var(--MI_THEME-fgTransparentWeak);

	> span {
		white-space: nowrap;
	}
}

.updatedAt {
	margin-inline-start: auto;
}

.arrow {
	display: grid;
	flex-shrink: 0;
	align-self: center;
	place-items: center;
	width: 20px;
	height: 28px;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 15px;
	opacity: .55;
	transition: color .18s ease, opacity .18s ease;
}

.unread {
	flex-shrink: 0;
	width: 8px;
	height: 8px;
	border-radius: 50%;
	background: var(--MI_THEME-accent);
}

@media (max-width: 520px) {
	.eftoefju {
		gap: 12px;
	}

	.thumb {
		width: 54px;
		height: 54px;
		border-radius: var(--MI-radius);

		> i {
			font-size: 21px;
		}
	}

	.body {
		gap: 4px;
	}

	.updatedAt {
		margin-inline-start: 0;
	}

	.arrow {
		display: none;
	}
}

@media (prefers-reduced-motion: reduce) {
	.eftoefju,
	.arrow {
		transition: none;
	}
}

</style>

<style lang="scss" module>
.directory {
	position: relative;
	isolation: isolate;
	overflow: hidden;
	display: flex;
	flex-direction: column;
	justify-content: space-between;
	padding: var(--MI-cardPadding);
	gap: var(--MI-marginHalf);
	box-sizing: border-box;
	min-block-size: 10rem;
	min-width: 0;
	container-type: inline-size;
	color: var(--MI_THEME-fg);
}

.sleeve {
	display: block;
	color: inherit;
	&::after { content: ''; position: absolute; inset: 0; }

	&:hover { text-decoration: none; }
	&:hover .titleText { color: var(--MI_THEME-link); }
}

.identity {
	min-width: 0;
}

.channelName {
	display: flex;
	align-items: center;
	gap: 5px;
	margin: 0;
	font-size: 1.08em;
	font-weight: 650;
	line-height: 1.3;
	color: var(--MI_THEME-fgHighlighted);
}

.titleText {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.directoryBadge {
	align-self: flex-start;
	margin-block-start: calc(-1 * var(--MI-cardPadding));
	margin-inline-end: calc(-1 * var(--MI-cardPadding));
}

.owner { flex: none; font-size: .72em; color: var(--MI_THEME-fgTransparentWeak); }
.unread { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--MI_THEME-accent); }
.introduction {
	display: -webkit-box;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	margin: 4px 0 0;
	overflow: hidden;
	overflow-wrap: anywhere;
	color: var(--MI_THEME-fgTransparent);
	font-size: .83em;
	line-height: 1.45;
}

.artwork {
	position: absolute;
	z-index: -1;
	inset: 0;
	overflow: hidden;
	pointer-events: none;
	opacity: .17;
}

.disc {
	/* The sleeve follows the theme; the vinyl itself keeps its charcoal material. */
	--vinyl: var(--MI-vinylBg);
	--groove: var(--MI-vinylGroove);
	position: absolute;
	top: 50%;
	inset-inline-end: -32px;
	display: grid;
	place-items: center;
	width: clamp(145px, 58cqi, 205px);
	aspect-ratio: 1;
	border-radius: 50%;
	transform: translateY(-50%) rotate(-10deg);
	background:
		conic-gradient(from 38deg, transparent 4%, var(--MI-vinylHighlight) 15%, transparent 28% 55%, var(--MI-vinylHighlightSoft) 66%, transparent 80%),
		repeating-radial-gradient(circle closest-side, var(--vinyl) 0 2px, var(--groove) 2.5px 3px, var(--vinyl) 3.5px 5px);
}

.discLabel {
	position: relative;
	display: grid;
	place-items: center;
	width: 53%;
	aspect-ratio: 1;
	overflow: hidden;
	box-sizing: border-box;
	border: 2px solid color-mix(in srgb, var(--channel-accent) 22%, var(--MI_THEME-panel));
	border-radius: 50%;
	background: color-mix(in srgb, var(--channel-accent) 18%, var(--MI_THEME-panel));
	color: var(--MI_THEME-fgHighlighted);

	> img { width: 100%; height: 100%; object-fit: cover; }
	> i { font-size: 17px; }
	&::after {
		content: '';
		position: absolute;
		width: 4px;
		height: 4px;
		border-radius: 50%;
		background: var(--vinyl);
	}
}

.footer {
	display: flex;
	align-items: center;
	min-height: 1.6rem;
	justify-content: space-between;
	gap: 8px;
	> button { position: relative; }
}

.facts {
	display: flex;
	align-items: center;
	min-width: 0;
	overflow: hidden;
	gap: 1px 8px;
	font-size: .77em;
	color: var(--MI_THEME-fgTransparentWeak);
	> span { white-space: nowrap; }
}

.sleeve:focus-visible {
	outline: 2px solid var(--MI_THEME-focus);
	outline-offset: -2px;
}
</style>
