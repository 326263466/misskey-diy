<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<button
	type="button"
	class="_button"
	:class="$style.root"
	:data-state="isFollowing ? 'following' : 'follow'"
	:aria-label="isFollowing ? i18n.ts.unfollow : i18n.ts.follow"
	:aria-busy="wait"
	:disabled="wait"
	@click.stop="onClick"
>
	<span :class="$style.labels">
		<span :class="[$style.label, { [$style.hidden]: isFollowing }]" :aria-hidden="isFollowing"><i class="ti ti-plus" aria-hidden="true"></i>{{ i18n.ts.follow }}</span>
		<span :class="[$style.label, { [$style.hidden]: !isFollowing }]" :aria-hidden="!isFollowing">{{ i18n.ts.youFollowing }}</span>
	</span>
</button>
</template>

<script lang="ts" setup>
import { ref } from 'vue';
import * as Misskey from 'misskey-js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';

const props = defineProps<{
	channel: Misskey.entities.Channel;
}>();

const isFollowing = ref(props.channel.isFollowing);
const wait = ref(false);

async function onClick() {
	if (wait.value) return;

	wait.value = true;

	try {
		if (isFollowing.value) {
			await misskeyApi('channels/unfollow', {
				channelId: props.channel.id,
			});
			isFollowing.value = false;
		} else {
			await misskeyApi('channels/follow', {
				channelId: props.channel.id,
			});
			isFollowing.value = true;
		}
	} catch (err) {
		// 按钮状态即为成功反馈，失败时需要提示
		if (!isAccountSessionErrorHandled(err)) os.toast(i18n.ts.somethingHappened, 'error');
		console.error(err);
	} finally {
		wait.value = false;
	}
}
</script>

<style lang="scss" module>
// 使用淡色区分关注状态，悬停时保持状态文案。
.root {
	position: relative;
	display: inline-flex;
	flex-shrink: 0;
	align-items: center;
	justify-content: center;
	min-width: 64px;
	height: 28px;
	padding: 0 14px;
	box-sizing: border-box;
	border-radius: 999px;
	font-size: 13px;
	white-space: nowrap;
	color: var(--MI_THEME-accent);
	background: var(--MI_THEME-accentedBg);
	transition: background-color .15s ease, color .15s ease;

	&:not(:disabled):hover {
		background: color-mix(in srgb, var(--MI_THEME-accent) 16%, var(--MI_THEME-panel));
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: 2px;
	}

	&:disabled {
		cursor: progress;
		opacity: .7;
	}

	&:is([data-state="following"]) {
		color: var(--MI_THEME-fg);
		background: var(--MI_THEME-buttonBg);

		&:not(:disabled):hover {
			background: var(--MI_THEME-buttonHoverBg);
		}
	}
}

.labels { display: grid; }

.label {
	grid-area: 1 / 1;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 4px;
}

.hidden { visibility: hidden; }

@media (prefers-reduced-motion: reduce) {
	.root { transition: none; }
}
</style>
