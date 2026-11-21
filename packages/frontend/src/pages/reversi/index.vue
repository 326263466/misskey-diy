<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<XGameDetailShell game="reversi">
	<template #actions>
		<section :class="$style.actions">
			<h2 :class="$style.sectionTitle">{{ i18n.ts._gameDetail.startPlaying }}</h2>
			<template v-if="!matchingAny && !matchingUser">
				<MkButton full primary rounded @click="matchAny">{{ i18n.ts._reversi.freeMatch }}</MkButton>
				<MkButton full rounded @click="matchUser">{{ i18n.ts.invite }}</MkButton>
			</template>
			<template v-else>
				<div :class="$style.waiting" role="status">
					<I18n v-if="matchingUser" :src="i18n.ts.waitingFor" tag="span">
						<template #x>
							<b><MkUserName :user="matchingUser"/></b>
						</template>
					</I18n>
					<span v-else>{{ i18n.ts._reversi.lookingForPlayer }}</span>
					<MkEllipsis/>
				</div>
				<MkButton full rounded @click="cancelMatching">{{ i18n.ts.cancel }}</MkButton>
			</template>
			<section v-if="invitations.length > 0 && !matchingAny && !matchingUser" :class="$style.invitations">
				<h3 :class="$style.invitationTitle">{{ i18n.ts.invitations }}</h3>
				<button v-for="user in invitations" :key="user.id" type="button" :class="$style.invitation" class="_button" @click="accept(user)">
					<MkUserName :user="user" :nowrap="true"/>
					<span :class="$style.invitationAccount">@{{ user.username }}</span>
				</button>
			</section>
		</section>
	</template>

	<div :class="$style.games">
		<div v-if="$i" :class="$style.tabs" role="group" :aria-label="i18n.ts._reversi.reversi">
			<button type="button" class="_button" :class="[$style.tab, { [$style.tabActive]: gameList === 'all' }]" :aria-pressed="gameList === 'all'" @click="gameList = 'all'">{{ i18n.ts._reversi.allGames }}</button>
			<button type="button" class="_button" :class="[$style.tab, { [$style.tabActive]: gameList === 'mine' }]" :aria-pressed="gameList === 'mine'" @click="gameList = 'mine'">{{ i18n.ts._reversi.myGames }}</button>
		</div>
		<h2 v-else :class="$style.sectionTitle">{{ i18n.ts._reversi.allGames }}</h2>
		<MkPagination :paginator="gameList === 'mine' ? myGamesPaginator : gamesPaginator" :pageEmpty="false">
			<template #default="{ items }">
				<ul :class="$style.gameList" role="list">
					<li v-for="g in items" :key="g.id">
						<MkA :class="$style.gameRow" :to="`/reversi/g/${g.id}`">
							<div :class="$style.players">
								<div :class="[$style.player, { [$style.winner]: g.winnerId === g.user1Id }]">
									<MkAvatar :class="$style.avatar" :user="g.user1" imageOnly aria-hidden="true"/>
									<MkUserName :class="$style.playerName" :user="g.user1" :nowrap="true"/>
								</div>
								<span :class="$style.separator" aria-hidden="true">/</span>
								<div :class="[$style.player, { [$style.winner]: g.winnerId === g.user2Id }]">
									<MkAvatar :class="$style.avatar" :user="g.user2" imageOnly aria-hidden="true"/>
									<MkUserName :class="$style.playerName" :user="g.user2" :nowrap="true"/>
								</div>
							</div>
							<div :class="$style.gameMeta">
								<span v-if="g.isStarted && !g.isEnded" :class="$style.playing">{{ i18n.ts._reversi.playing }}</span>
								<span v-else-if="!g.isEnded" :class="$style.pending">{{ i18n.ts._reversi.thisGameIsStartedSoon }}</span>
								<span v-else>{{ i18n.ts._reversi.ended }}</span>
								<MkTime :class="$style.gameTime" :time="g.createdAt"/>
							</div>
						</MkA>
					</li>
				</ul>
			</template>
		</MkPagination>
	</div>

	<template #secondary>
		<XGameDetailRules :rules="[
			i18n.ts._gameDetail.reversiRule1,
			i18n.ts._gameDetail.reversiRule2,
			i18n.ts._gameDetail.reversiRule3,
		]"/>
	</template>
</XGameDetailShell>
</template>

<script lang="ts" setup>
import { markRaw, onDeactivated, onMounted, onUnmounted, ref } from 'vue';
import * as Misskey from 'misskey-js';
import { useInterval } from '@@/js/use-interval.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { definePage } from '@/page.js';
import { useStream } from '@/stream.js';
import MkButton from '@/components/MkButton.vue';
import XGameDetailShell from '@/pages/game-detail-shell.vue';
import XGameDetailRules from '@/pages/game-detail-rules.vue';
import { i18n } from '@/i18n.js';
import { $i } from '@/i.js';
import MkPagination from '@/components/MkPagination.vue';
import { useRouter } from '@/router.js';
import * as os from '@/os.js';
import { pleaseLogin } from '@/utility/please-login.js';
import * as sound from '@/utility/sound.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';

const gameList = ref<'all' | 'mine'>('all');

const myGamesPaginator = markRaw(new PagedPaginator('reversi/games', {
	pageSize: 10,
	params: {
		my: true,
	},
}));

const gamesPaginator = markRaw(new PagedPaginator('reversi/games', {
	pageSize: 10,
}));

const router = useRouter();

if ($i) {
	const connection = useStream().useChannel('reversi');

	connection.on('matched', x => {
		if (matchingUser.value != null || matchingAny.value) {
			startGame(x.game);
		}
	});

	connection.on('invited', invitation => {
		if (invitations.value.some(x => x.id === invitation.user.id)) return;
		invitations.value.unshift(invitation.user);
	});

	onUnmounted(() => {
		connection.dispose();
	});
}

const invitations = ref<Misskey.entities.UserLite[]>([]);
const matchingUser = ref<Misskey.entities.UserLite | null>(null);
const matchingAny = ref<boolean>(false);
const noIrregularRules = ref<boolean>(false);

function startGame(game: Misskey.entities.ReversiGameDetailed) {
	matchingUser.value = null;
	matchingAny.value = false;

	sound.playUrl('/client-assets/reversi/matched.mp3', {
		volume: 1,
		playbackRate: 1,
	});

	router.push('/reversi/g/:gameId', {
		params: {
			gameId: game.id,
		},
	});
}

async function matchHeatbeat() {
	if (matchingUser.value) {
		const res = await misskeyApi('reversi/match', {
			userId: matchingUser.value.id,
		});

		if (res != null) {
			startGame(res);
		}
	} else if (matchingAny.value) {
		const res = await misskeyApi('reversi/match', {
			userId: null,
			noIrregularRules: noIrregularRules.value,
		});

		if (res != null) {
			startGame(res);
		}
	}
}

async function matchUser() {
	const isLoggedIn = await pleaseLogin();
	if (!isLoggedIn) return;

	const user = await os.selectUser({ includeSelf: false, localOnly: true });
	if (user == null) return;

	matchingUser.value = user;

	matchHeatbeat();
}

async function matchAny(ev: PointerEvent) {
	const isLoggedIn = await pleaseLogin();
	if (!isLoggedIn) return;

	os.popupMenu([{
		text: i18n.ts._reversi.allowIrregularRules,
		action: () => {
			noIrregularRules.value = false;
			matchingAny.value = true;
			matchHeatbeat();
		},
	}, {
		text: i18n.ts._reversi.disallowIrregularRules,
		action: () => {
			noIrregularRules.value = true;
			matchingAny.value = true;
			matchHeatbeat();
		},
	}], ev.currentTarget ?? ev.target);
}

function cancelMatching() {
	if (matchingUser.value) {
		misskeyApi('reversi/cancel-match', { userId: matchingUser.value.id });
		matchingUser.value = null;
	} else if (matchingAny.value) {
		misskeyApi('reversi/cancel-match', { userId: null });
		matchingAny.value = false;
	}
}

async function accept(user: Misskey.entities.UserLite) {
	const game = await misskeyApi('reversi/match', {
		userId: user.id,
	});
	if (game != null) {
		startGame(game);
	}
}

useInterval(matchHeatbeat, 1000 * 5, {
	immediate: false,
	afterMounted: true,
	keepRunningWhenHidden: true, // バックグラウンドタブでもマッチング待機を維持する必要がある
});

onMounted(() => {
	misskeyApi('reversi/invitations').then(_invitations => {
		invitations.value = _invitations;
	});

	window.addEventListener('beforeunload', cancelMatching);
});

onDeactivated(() => {
	cancelMatching();
});

onUnmounted(() => {
	cancelMatching();
});

definePage(() => ({
	title: i18n.ts._reversi.reversi,
	icon: 'ti ti-device-gamepad',
}));
</script>

<style lang="scss" module>
.sectionTitle {
	margin: 0;
	font-size: 1.08em;
	font-weight: 700;
	line-height: 1.5;
}

.actions {
	display: grid;
	gap: var(--MI-margin);
	min-width: 0;
}

.waiting {
	padding: var(--MI-margin) 0;
	line-height: 1.8;
	overflow-wrap: anywhere;
}

.invitations {
	display: grid;
	gap: var(--MI-marginHalf);
}

.invitationTitle {
	margin: 0;
	font-size: .9em;
}

.invitation {
	display: grid;
	gap: 4px;
	min-width: 0;
	padding: var(--MI-marginHalf);
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-buttonBg);
	text-align: left;
	overflow: hidden;

	&:hover {
		background: var(--MI_THEME-buttonHoverBg);
	}
}

.invitationAccount {
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .8em;
	overflow: hidden;
	text-overflow: ellipsis;
}

.games {
	container-type: inline-size;
	display: grid;
	gap: var(--MI-margin);
	min-width: 0;
}

.tabs {
	display: flex;
	flex-wrap: wrap;
	gap: var(--MI-marginHalf);
}

.tab {
	padding: 10px 14px;
	border-radius: var(--MI-radius);
	color: var(--MI_THEME-fgTransparentWeak);
	font-weight: 600;

	&:hover {
		background: var(--MI_THEME-buttonHoverBg);
	}
}

.tabActive {
	background: var(--MI_THEME-accentedBg);
	color: var(--MI_THEME-accent);
}

.gameList {
	display: grid;
	gap: var(--MI-marginHalf);
	margin: 0;
	padding: 0;
	list-style: none;
}

.gameRow {
	display: grid;
	grid-template-columns: minmax(0, 1fr) auto;
	align-items: center;
	gap: var(--MI-margin);
	padding: 12px;
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-panelHighlight);
	color: var(--MI_THEME-fg);

	&:hover {
		background: var(--MI_THEME-buttonHoverBg);
		color: var(--MI_THEME-fg);
		text-decoration: none;
	}
}

.gameRow:focus-visible,
.tab:focus-visible,
.invitation:focus-visible {
	outline: 2px solid var(--MI_THEME-focus);
	outline-offset: 2px;
}

.players {
	display: grid;
	grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
	align-items: center;
	gap: var(--MI-marginHalf);
	min-width: 0;
}

.player {
	display: flex;
	align-items: center;
	gap: var(--MI-marginHalf);
	min-width: 0;
}

.avatar {
	flex: none;
	width: 34px;
	height: 34px;
}

.playerName {
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	font-size: .9em;
}

.separator {
	color: var(--MI_THEME-fgTransparentWeak);
}

.winner,
.playing {
	color: var(--MI_THEME-accent);
	font-weight: 600;
}

.pending {
	color: var(--MI_THEME-warn);
}

.gameMeta {
	display: flex;
	flex-direction: column;
	align-items: flex-end;
	gap: 4px;
	font-size: .8em;
	line-height: 1.5;
}

.gameTime {
	color: var(--MI_THEME-fgTransparentWeak);
}

@container (max-width: 460px) {
	.gameRow {
		grid-template-columns: minmax(0, 1fr);
		gap: var(--MI-marginHalf);
	}

	.gameMeta {
		flex-direction: row;
		justify-content: space-between;
		align-items: center;
		gap: var(--MI-marginHalf);
	}
}
</style>
