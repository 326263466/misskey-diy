<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal
	ref="modal"
	v-slot="{ type, maxHeight }"
	:preferType="preferedModalType"
	:anchor="anchor"
	align="right"
	:transparentBg="true"
	:anchorElement="anchorElement"
	@click="modal?.close()"
	@closed="emit('closed')"
	@esc="modal?.close()"
>
	<div
		v-if="$i != null"
		class="_popup _shadow"
		:class="[$style.root, { [$style.asDrawer]: type === 'drawer' }]"
		:style="{ maxHeight: maxHeight ? Math.min(maxHeight, 620) + 'px' : '' }"
	>
		<div :class="[$style.zoneCard, $style.profileCard]">
			<MkA :to="userPage($i)" :class="$style.profileHeader" @click.passive="close()">
				<div :class="$style.nameRow">
					<span :class="$style.displayName"><MkUserName :user="$i" :nowrap="true"/></span>
					<MkUserRoles :user="$i" compact/>
				</div>
				<div :class="$style.acctRow">
					<MkAcct :user="$i"/>
				</div>
			</MkA>

			<div :class="$style.statsStrip">
				<button type="button" class="_button" :class="$style.statItem" @click="openFollow('following')">
					<span :class="$style.statValue">{{ number($i.followingCount) }}</span>
					<span :class="$style.statLabel">{{ i18n.ts.following }}</span>
				</button>
				<button type="button" class="_button" :class="$style.statItem" @click="openFollow('followers')">
					<span :class="$style.statValue">{{ number($i.followersCount) }}</span>
					<span :class="$style.statLabel">{{ i18n.ts.followers }}</span>
				</button>
				<MkA :to="userPage($i, 'notes')" :class="$style.statItem" @click.passive="close()">
					<span :class="$style.statValue">{{ number($i.notesCount) }}</span>
					<span :class="$style.statLabel">{{ i18n.ts.notes }}</span>
				</MkA>
			</div>
		</div>

		<div :class="[$style.zoneCard, $style.statusZone]">
			<button
				type="button"
				class="_button"
				:class="$style.statusTrigger"
				:aria-expanded="statusExpanded"
				@click="statusExpanded = !statusExpanded"
			>
				<span :class="[$style.statusDot, $style[`status_${activeStatusKey}`]]" aria-hidden="true"></span>
				<span :class="$style.menuText">{{ i18n.ts.onlineStatus }}</span>
				<span :class="$style.menuCaption">{{ onlineStatusCaption }}</span>
				<i class="ti ti-chevron-down" :class="[$style.menuChevron, { [$style.chevronOpen]: statusExpanded }]" aria-hidden="true"></i>
			</button>

			<div v-if="statusExpanded" :class="$style.statusGrid" role="radiogroup" :aria-label="i18n.ts.onlineStatus">
				<button
					v-for="option in statusOptions"
					:key="option.value"
					type="button"
					role="radio"
					:aria-checked="activeStatusKey === option.value"
					:title="i18n.ts._onlineStatus._descriptions[option.value]"
					class="_button"
					:class="[$style.statusOption, $style[`statusOption_${option.value}`], { [$style.statusOptionActive]: activeStatusKey === option.value }]"
					@click="chooseOnlineStatus(option.value)"
				>
					<i :class="[option.icon, $style.statusOptionIcon]" aria-hidden="true"></i>
					<span :class="$style.statusOptionLabel">{{ option.label }}</span>
				</button>
			</div>
		</div>

		<div :class="[$style.zoneCard, $style.menuZone]">
			<MkA to="/settings" :class="$style.menuItem" @click.passive="close()">
				<i class="ti ti-settings" :class="$style.menuIcon" aria-hidden="true"></i>
				<span :class="$style.menuText">{{ i18n.ts.userSettings }}</span>
			</MkA>
			<button v-if="hasOtherAccounts" type="button" class="_button" :class="$style.menuItem" @click="openSwitchAccountMenu">
				<i class="ti ti-switch-horizontal" :class="$style.menuIcon" aria-hidden="true"></i>
				<span :class="$style.menuText">{{ i18n.ts.switchAccount }}</span>
				<i class="ti ti-chevron-right" :class="$style.menuChevron" aria-hidden="true"></i>
			</button>
			<button type="button" class="_button" :class="$style.menuItem" @click="openAddAccountMenu">
				<i class="ti ti-plus" :class="$style.menuIcon" aria-hidden="true"></i>
				<span :class="$style.menuText">{{ i18n.ts.addAccount }}</span>
				<i class="ti ti-chevron-right" :class="$style.menuChevron" aria-hidden="true"></i>
			</button>
			<MkA to="/settings/accounts" :class="$style.menuItem" @click.passive="close()">
				<i class="ti ti-users" :class="$style.menuIcon" aria-hidden="true"></i>
				<span :class="$style.menuText">{{ i18n.ts.manageAccounts }}</span>
			</MkA>
			<MkA v-if="$i.isAdmin || $i.isModerator" to="/admin" :class="$style.menuItem" @click.passive="close()">
				<i :class="[navigationIcons.controlPanel, $style.menuIcon]" aria-hidden="true"></i>
				<span :class="$style.menuText">{{ i18n.ts.controlPanel }}</span>
			</MkA>
		</div>

		<div :class="[$style.zoneCard, $style.footerZone]">
			<button type="button" class="_button" :class="[$style.menuItem, $style.logoutItem]" @click="logout">
				<i class="ti ti-logout" :class="$style.menuIcon" aria-hidden="true"></i>
				<span :class="$style.menuText">{{ i18n.ts.logout }}</span>
			</button>
		</div>
	</div>
</MkModal>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref, useTemplateRef } from 'vue';
import MkModal from '@/components/MkModal.vue';
import MkUserRoles from '@/components/MkUserRoles.vue';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { getAccountMenu, getAccounts, getAccountWithSigninDialog, getAccountWithSignupDialog, switchAccount } from '@/accounts.js';
import { host } from '@@/js/config.js';
import { signout } from '@/signout.js';
import { navigationIcons } from '@/navigation-icons.js';
import { deviceKind } from '@/utility/device-kind.js';
import { selectOnlineStatus } from '@/utility/online-status.js';
import type { SelectableOnlineStatus } from '@/utility/online-status.js';
import { openUserFollowDialog } from '@/utility/user-follow-dialog.js';
import { getHTMLElementOrNull } from '@/utility/get-dom-node-or-null.js';
import { userPage } from '@@/js/user.js';
import number from '@/filters/number.js';

const props = withDefaults(defineProps<{
	anchorElement?: HTMLElement | null;
	anchor?: { x: string; y: string; };
}>(), {
	anchorElement: null,
	anchor: () => ({ x: 'center', y: 'bottom' }),
});

const emit = defineEmits<{
	(ev: 'closed'): void;
}>();

const preferedModalType = (deviceKind === 'desktop' && props.anchorElement != null) ? 'popup' :
	deviceKind === 'smartphone' ? 'drawer' :
	'dialog';

const modal = useTemplateRef('modal');
const hasOtherAccounts = ref(false);
const statusExpanded = ref(false);

const statusOptions: { value: SelectableOnlineStatus; label: string; icon: string }[] = [
	{ value: 'online', label: i18n.ts._onlineStatus.online, icon: 'ti ti-circle-filled' },
	{ value: 'away', label: i18n.ts._onlineStatus.away, icon: 'ti ti-clock' },
	{ value: 'busy', label: i18n.ts._onlineStatus.busy, icon: 'ti ti-circle-minus' },
	{ value: 'doNotDisturb', label: i18n.ts._onlineStatus.doNotDisturb, icon: 'ti ti-bell-off' },
	{ value: 'invisible', label: i18n.ts._onlineStatus.invisible, icon: 'ti ti-eye-off' },
];

const activeStatusKey = computed<SelectableOnlineStatus>(() => $i?.onlineStatusOverride ?? 'online');

const onlineStatusCaption = computed(() => {
	switch (activeStatusKey.value) {
		case 'away': return i18n.ts._onlineStatus.away;
		case 'busy': return i18n.ts._onlineStatus.busy;
		case 'doNotDisturb': return i18n.ts._onlineStatus.doNotDisturb;
		case 'invisible': return i18n.ts._onlineStatus.invisible;
		default: return i18n.ts._onlineStatus.online;
	}
});

onMounted(async () => {
	if ($i == null) return;
	const currentAccountId = $i.id;
	const accounts = await getAccounts();
	hasOtherAccounts.value = accounts.some(account => account.id !== currentAccountId);
});

function close() {
	modal.value?.close();
}

function openFollow(type: 'following' | 'followers') {
	if ($i == null) return;
	const target = $i;
	close();
	openUserFollowDialog(target, type);
}

function chooseOnlineStatus(status: SelectableOnlineStatus) {
	if (status === 'away' || status === 'busy' || status === 'doNotDisturb') {
		close();
		selectOnlineStatus(status);
		return;
	}
	void selectOnlineStatus(status);
}

async function openSwitchAccountMenu(ev: MouseEvent) {
	const anchor = getHTMLElementOrNull(ev.currentTarget ?? ev.target);
	const items = await getAccountMenu({ withExtraOperation: false });
	if (items.length === 0) return;
	void os.popupMenu(items, anchor, {
		placement: 'left',
	});
}

function openAddAccountMenu(ev: MouseEvent) {
	const anchor = getHTMLElementOrNull(ev.currentTarget ?? ev.target);
	void os.popupMenu([{
		text: i18n.ts.existingAccount,
		action: () => {
			close();
			getAccountWithSigninDialog().then(res => {
				if (res != null) {
					os.success();
				}
			});
		},
	}, {
		text: i18n.ts.createAccount,
		action: () => {
			close();
			getAccountWithSignupDialog().then(res => {
				if (res != null) {
					switchAccount(host, res.id);
				}
			});
		},
	}], anchor, {
		placement: 'left',
	});
}

async function logout() {
	close();
	const { canceled } = await os.confirm({
		type: 'warning',
		compact: true,
		title: i18n.ts.logoutConfirm,
		text: i18n.ts.logoutWillClearClientData,
		okText: i18n.ts.logout,
		cancelText: i18n.ts._dialog.keepUsing,
	});
	if (canceled) return;
	await signout();
}
</script>

<style lang="scss" module>
@use '../../styles/layout.scss';

.root {
	width: min(264px, calc(100vw - 24px));
	max-height: min(560px, calc(100dvh - var(--MI-pageGap) * 2));
	padding: 8px;
	display: flex;
	flex-direction: column;
	gap: 6px;
	box-sizing: border-box;
	overflow: auto;
	overscroll-behavior: contain;
	border: var(--MI-divider);
	color: var(--MI_THEME-fg);
	font-size: 1rem;

	&.asDrawer {
		width: 100%;
		border-radius: var(--MI-dialogRadius) var(--MI-dialogRadius) 0 0;
		padding-bottom: max(env(safe-area-inset-bottom, 0px), 12px);
	}
}

.zoneCard {
	border-radius: var(--MI-radius);
	background: color-mix(in srgb, var(--MI_THEME-fg) 4.5%, var(--MI_THEME-popup));
	overflow: hidden;
}

.profileCard {
	display: flex;
	flex-direction: column;
}

.profileHeader {
	display: flex;
	flex-direction: column;
	gap: 2px;
	padding: 12px 12px 10px;
	color: inherit;
	text-decoration: none;
	transition: color 0.15s ease;

	&:hover {
		text-decoration: none;
		color: var(--MI_THEME-accent);
	}
}

.nameRow {
	display: flex;
	align-items: center;
	gap: 6px;
	min-width: 0;
}

.displayName {
	min-width: 0;
	font-size: layout.to-rem(16px);
	font-weight: 700;
	letter-spacing: -0.02em;
	line-height: 1.25;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.acctRow {
	font-size: layout.to-rem(12px);
	color: var(--MI_THEME-fgTransparentWeak);
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.statsStrip {
	padding: 8px 0;
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	border-top: var(--MI-divider);
}

.statItem {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 2px;
	padding: 2px 4px;
	color: inherit;
	text-decoration: none;
	transition: color 0.15s ease;

	& + & {
		border-left: var(--MI-divider);
	}

	&:hover {
		text-decoration: none;

		.statValue {
			color: var(--MI_THEME-accent);
		}
	}
}

.statValue {
	font-size: layout.to-rem(16px);
	font-weight: 700;
	letter-spacing: -0.02em;
	line-height: 1.2;
	font-variant-numeric: tabular-nums;
	transition: color 0.15s ease;
}

.statLabel {
	font-size: layout.to-rem(12px);
	color: var(--MI_THEME-fgTransparentWeak);
	line-height: 1.2;
}

.statusZone {
	padding: 4px;
}

.statusTrigger {
	display: flex;
	align-items: center;
	gap: 8px;
	width: 100%;
	height: layout.to-rem(32px);
	box-sizing: border-box;
	padding: 0 8px;
	color: var(--MI_THEME-fg);
	font-size: 1rem;
	line-height: 1;
	text-align: left;
	transition: color 0.15s ease;

	&:hover {
		color: var(--MI_THEME-accent);
	}
}

.statusGrid {
	margin-top: 4px;
	padding: 4px;
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 5px;
	border-top: var(--MI-divider);
}

.statusOption {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 5px;
	padding: 8px 4px;
	border-radius: var(--MI-radius);
	border: 1px solid transparent;
	background: var(--MI_THEME-popup);
	color: var(--MI_THEME-fgTransparentWeak);
	transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;

	&:hover {
		color: var(--MI_THEME-fg);
	}
}

.statusOptionIcon {
	font-size: layout.to-rem(15px);
}

.statusOptionLabel {
	font-size: layout.to-rem(12px);
	line-height: 1.2;
	white-space: nowrap;
}

.statusOption_online {
	.statusOptionIcon { color: #22c55e; font-size: layout.to-rem(11px); }
	&.statusOptionActive {
		border-color: var(--MI_THEME-accent);
		background: var(--MI_THEME-popup);
		color: var(--MI_THEME-fg);
		font-weight: 600;
	}
}

.statusOption_away {
	.statusOptionIcon { color: #f59e0b; }
	&.statusOptionActive {
		border-color: var(--MI_THEME-accent);
		background: var(--MI_THEME-popup);
		color: var(--MI_THEME-fg);
		font-weight: 600;
	}
}

.statusOption_busy {
	.statusOptionIcon { color: #f97316; }
	&.statusOptionActive {
		border-color: var(--MI_THEME-accent);
		background: var(--MI_THEME-popup);
		color: var(--MI_THEME-fg);
		font-weight: 600;
	}
}

.statusOption_doNotDisturb {
	.statusOptionIcon { color: #ef4444; }
	&.statusOptionActive {
		border-color: var(--MI_THEME-accent);
		background: var(--MI_THEME-popup);
		color: var(--MI_THEME-fg);
		font-weight: 600;
	}
}

.statusOption_invisible {
	.statusOptionIcon { color: #64748b; }
	&.statusOptionActive {
		border-color: var(--MI_THEME-accent);
		background: var(--MI_THEME-popup);
		color: var(--MI_THEME-fg);
		font-weight: 600;
	}
}

.menuZone {
	display: flex;
	flex-direction: column;
	padding: 4px 0;
}

.footerZone {
	padding: 4px 0;
}

.menuItem {
	display: flex;
	align-items: center;
	gap: 10px;
	width: 100%;
	height: layout.to-rem(34px);
	box-sizing: border-box;
	padding: 0 12px;
	color: var(--MI_THEME-fg);
	text-decoration: none;
	font-size: 1rem;
	line-height: 1;
	text-align: left;
	transition: color 0.15s ease;

	&:hover {
		text-decoration: none;
		color: var(--MI_THEME-accent);

		.menuIcon,
		.menuChevron {
			color: var(--MI_THEME-accent);
		}
	}
}

.menuIcon {
	font-size: layout.to-rem(16px);
	color: var(--MI_THEME-fgTransparentWeak);
	flex-shrink: 0;
	transition: color 0.15s ease;
}

.menuText {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.statusDot {
	width: 8px;
	height: 8px;
	border-radius: 50%;
	flex-shrink: 0;
}

.status_online {
	background: #22c55e;
}

.status_away {
	background: #f59e0b;
}

.status_busy,
.status_doNotDisturb {
	background: #ef4444;
}

.status_invisible {
	background: #64748b;
}

.menuCaption {
	max-width: 72px;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	font-size: layout.to-rem(12px);
	color: var(--MI_THEME-fgTransparentWeak);
}

.menuChevron {
	font-size: layout.to-rem(14px);
	color: var(--MI_THEME-fgTransparentWeak);
	flex-shrink: 0;
	transition: color 0.15s ease, rotate 0.18s ease;
}

.chevronOpen {
	rotate: 180deg;
}

.logoutItem {
	color: var(--MI_THEME-fgTransparentWeak);

	&:hover {
		color: var(--MI_THEME-error);

		.menuIcon {
			color: var(--MI_THEME-error);
		}
	}
}
</style>
