<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard>
	<template #header-after>
		<div :class="$style.headerFilters">
			<div :class="$style.filters" role="group" :aria-label="i18n.ts.filter">
				<div class="_tabList" :class="$style.filterTabs">
					<button v-for="option in scopeOptions" :key="option.value" type="button" class="_button _tabUnderline" :class="[$style.filterTab, { [$style.filterTabActive]: scope === option.value, _tabUnderlineAnimated: prefer.s.animation }]" :aria-pressed="scope === option.value" @click="selectScope(option.value)">{{ option.label }}</button>
				</div>
				<button v-tooltip="i18n.ts.reload" type="button" class="_button _iconButton" :class="$style.refresh" :disabled="refreshing" :aria-busy="refreshing || undefined" :aria-label="i18n.ts.reload" @click="paginator.reload()"><MkLoading v-if="refreshing" em/><i v-else class="ti ti-refresh" aria-hidden="true"></i></button>
			</div>
		</div>
	</template>
	<section class="_gaps" :class="$style.root">
		<MkPagination :paginator="paginator" pageEmpty inPageFooter>
			<template #empty><div :class="$style.empty"><p>{{ i18n.ts._redPacket.empty }}</p></div></template>
			<template #default="{ items }">
				<div :class="$style.grid">
					<article v-for="packet in items" :key="packet.id" class="_gaps_s" :class="$style.entry">
						<button type="button" class="_button" :class="$style.coverButton" :disabled="!canLoad" :aria-label="`${i18n.ts._redPacket.viewClaimDetails}：${packet.password || packet.message || i18n.ts._redPacket.defaultMessage}`" aria-haspopup="dialog" @click="showClaims(packet, $event)">
							<MkRedPacketCover :imageUrl="packet.coverUrl" :message="packet.password || packet.message">
								<span :class="$style.coverStatus">{{ packet.claimedCoins != null ? i18n.tsx._redPacket.receivedCoins({ coins: formatCoins(packet.claimedCoins) }) : i18n.ts._redPacket[packet.status] }}</span>
							</MkRedPacketCover>
						</button>
						<div :class="$style.meta"><span>{{ i18n.tsx._redPacket.summaryTotal({ coins: formatCoins(packet.totalCoins) }) }}</span><span>{{ i18n.tsx._redPacket.summaryCount({ claimed: packet.count - packet.remainingCount, count: packet.count }) }}</span></div>
						<span :class="$style.expiry">{{ i18n.ts._redPacket.expiresAt }}: <MkTime :time="packet.expiresAt" mode="detail"/></span>
					</article>
				</div>
			</template>
		</MkPagination>
	</section>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, markRaw, onActivated, onBeforeUnmount, onDeactivated, ref, watch } from 'vue';
import type { entities } from 'misskey-js';
import MkPagination from '@/components/MkPagination.vue';
import MkRedPacketClaimDialog from '@/components/MkRedPacketClaimDialog.vue';
import MkRedPacketCover from '@/components/MkRedPacketCover.vue';
import { ensureSignin } from '@/i.js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { prefer } from '@/preferences.js';
import { definePage } from '@/page.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { useLoadingIndicator } from '@/composables/use-loading-indicator.js';
import { DI } from '@/di.js';
import * as os from '@/os.js';

ensureSignin();
const scope = ref<'sent' | 'received'>('sent');
const scopeOptions = [{ value: 'sent' as const, label: i18n.ts._redPacket.sentShort }, { value: 'received' as const, label: i18n.ts._redPacket.receivedShort }];
const paginator = markRaw(new PagedPaginator('red-packets/list', {
	computedParams: computed(() => ({ scope: scope.value })),
}));
const pageActive = inject(DI.pageActive, ref(true));
const refreshing = useLoadingIndicator(paginator.fetching);
const active = ref(true);
const canLoad = computed(() => active.value && pageActive.value);
let closeClaimsDialog: (() => void) | undefined;

function showClaims(packet: entities.RedPacketsListResponse['items'][number], event: MouseEvent) {
	if (!canLoad.value || closeClaimsDialog) return;
	const scopeAtOpen = scope.value;
	const closeRequested = ref(false);
	const close = () => { closeRequested.value = true; };
	const { dispose } = os.popup(MkRedPacketClaimDialog, {
		redPacketId: packet.id,
		authorId: packet.senderId,
		redPacket: packet,
		detailsOnly: true,
		closeRequested,
		returnFocusTo: event.currentTarget instanceof HTMLElement ? event.currentTarget : undefined,
	}, {
		updated: () => {
			if (canLoad.value && scope.value === scopeAtOpen) void paginator.reload();
		},
		closed: () => {
			if (closeClaimsDialog === close) closeClaimsDialog = undefined;
			dispose();
		},
	});
	closeClaimsDialog = close;
}

function selectScope(nextScope: 'sent' | 'received') {
	if (scope.value === nextScope) return;
	closeClaimsDialog?.();
	scope.value = nextScope;
}

function formatCoins(coins: number): string {
	return coins.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

watch(canLoad, value => { if (!value) closeClaimsDialog?.(); }, { flush: 'sync' });
onActivated(() => { active.value = true; });
onDeactivated(() => { active.value = false; closeClaimsDialog?.(); });
onBeforeUnmount(() => { active.value = false; closeClaimsDialog?.(); });
definePage(() => ({ title: i18n.ts._redPacket.history, icon: navigationIcons.redPacket }));
</script>

<style lang="scss" module>
.headerFilters { padding: var(--MI-pageContentPadding, var(--MI-cardPadding)) var(--MI-pageContentPadding, var(--MI-cardPadding)) 0; background: var(--MI_THEME-panel); }
.refresh { align-self: flex-start; margin-left: auto; color: var(--MI_THEME-fgTransparentWeak); }
.filterTabActive { --MI-tabUnderlineOpacity: 1; color: var(--MI_THEME-accent); font-weight: bold; }
.filterTab { padding: 0 0 var(--MI-marginHalf); color: var(--MI_THEME-fgTransparentWeak); &:hover { color: var(--MI_THEME-fg); } }
.filters { display: flex; flex-wrap: wrap; gap: 16px; border-bottom: var(--MI-divider); }
.filterTabs { display: flex; flex-wrap: wrap; }
.root { min-width: 0; }
.root p { margin: 0; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr)); gap: var(--MI-cardGap); }
.entry { min-width: 0; }
.coverButton {
	display: block;
	width: 100%;
	border-radius: var(--MI-radius);

	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 3px; }
}
.coverStatus { display: block; font-size: .85em; }
.meta, .expiry { display: flex; flex-wrap: wrap; justify-content: space-between; gap: var(--MI-marginHalf); color: var(--MI_THEME-fgTransparentWeak); font-size: .85em; }
.expiry { justify-content: flex-start; }
.empty { display: grid; min-height: 160px; place-items: center; color: var(--MI_THEME-fgTransparentWeak); }
</style>
