<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<component :is="prefer.s.enablePullToRefresh ? MkPullToRefresh : 'div'" :refresher="() => reload()">
	<div class="_pageBody">
		<div ref="rootEl" class="ftskorzw" :class="{ wide: !narrow }" style="container-type: inline-size;">
			<div class="main _gaps _cardStack">
				<div class="profile _gaps _cardStack">
					<MkAccountMoved v-if="user.movedTo" :movedTo="user.movedTo"/>
					<MkRemoteCaution v-if="user.host != null" :href="user.url ?? user.uri!"/>
					<MkInfo v-if="user.host == null && user.username.includes('.')">{{ i18n.ts.isSystemAccount }}</MkInfo>

					<div :key="user.id" class="main _panel">
						<div class="banner-container">
							<div class="banner">
								<div v-if="bannerUrl" class="banner-image" :style="{ backgroundImage: `url(${JSON.stringify(bannerUrl)})` }">
									<img data-image-fade-background :src="bannerUrl" alt="" style="display: none;"/>
								</div>
							</div>
							<div class="fade"></div>
							<div class="title">
								<div class="name" :class="$style.nameRow">
									<MkUserNameGroup :user="user" :class="$style.profileName">
										<button v-if="remarkName" type="button" class="_button" :class="[$style.displayName, $style.remark]" :disabled="remarkLoading || remarkSaving" :title="`${i18n.ts.name}: ${user.name ?? user.username}`" :aria-label="`${i18n.ts._userIdentity.editRemarkName}: ${remarkName}`" @click="editRemarkName">{{ remarkName }}</button>
										<MkUserName v-else :class="$style.displayName" :user="user" :nowrap="true"/>
									</MkUserNameGroup>
									<MkUserRoles :user="user"/>
								</div>
								<div class="bottom" :class="$style.bannerUserInfo">
									<span class="username" :class="$style.bannerUsername"><MkAcct :user="user" :detail="true"/></span>
									<span v-if="user.isLocked"><i class="ti ti-lock"></i></span>
								</div>
							</div>
							<span v-if="blockLabel" class="followed">{{ blockLabel }}</span>
							<span v-else-if="$i && $i.id != user.id && user.isFollowed" class="followed">{{ i18n.ts.followsYou }}</span>
							<div class="actions">
								<button v-tooltip="i18n.ts.more" class="menu _button" :aria-label="i18n.ts.more" @click="menu"><i class="ti ti-dots"></i></button>
								<MkFollowButton v-if="$i?.id != user.id" v-model:user="user" large class="koudoku"/>
							</div>
						</div>
						<MkAvatar class="avatar" :user="user" indicator/>
						<div class="title">
							<div class="name" :class="[$style.nameRow, $style.centeredNameRow]">
								<MkUserNameGroup :user="user" :class="$style.profileName">
									<button v-if="remarkName" type="button" class="_button" :class="[$style.displayName, $style.remark]" :disabled="remarkLoading || remarkSaving" :title="`${i18n.ts.name}: ${user.name ?? user.username}`" :aria-label="`${i18n.ts._userIdentity.editRemarkName}: ${remarkName}`" @click="editRemarkName">{{ remarkName }}</button>
									<MkUserName v-else :class="$style.displayName" :user="user" :nowrap="true"/>
								</MkUserNameGroup>
								<MkUserRoles :user="user"/>
							</div>
							<div class="bottom">
								<span class="username"><MkAcct :user="user" :detail="true"/></span>
								<span v-if="user.isLocked"><i class="ti ti-lock"></i></span>
							</div>
						</div>
						<div v-if="user.followedMessage != null" class="followedMessage">
							<MkFukidashi class="fukidashi" :tail="narrow ? 'none' : 'left'" negativeMargin>
								<div class="messageHeader">{{ i18n.ts.messageToFollower }}</div>
								<div><MkSparkle><Mfm :plain="true" :text="user.followedMessage" :author="user" class="_selectable"/></MkSparkle></div>
							</MkFukidashi>
						</div>
						<div class="description">
							<MkOmit>
								<Mfm v-if="user.description" :text="user.description" :isNote="false" :author="user" class="_selectable"/>
								<p v-else class="empty">{{ i18n.ts.noAccountDescription }}</p>
							</MkOmit>
						</div>
						<div class="fields">
							<dl v-if="user.location" class="field">
								<dt class="name"><i class="ti ti-map-pin ti-fw"></i> {{ i18n.ts.location }}</dt>
								<dd class="value"><Mfm :text="user.location" :plain="true" :author="user" class="_selectable"/></dd>
							</dl>
							<dl v-if="user.company" class="field">
								<dt class="name"><i class="ti ti-building ti-fw" aria-hidden="true"></i> {{ i18n.ts._profile.company }}</dt>
								<dd class="value"><Mfm :text="user.company" :plain="true" :author="user" class="_selectable"/></dd>
							</dl>
							<dl v-if="user.jobTitle" class="field">
								<dt class="name"><i class="ti ti-briefcase ti-fw" aria-hidden="true"></i> {{ i18n.ts._profile.jobTitle }}</dt>
								<dd class="value"><Mfm :text="user.jobTitle" :plain="true" :author="user" class="_selectable"/></dd>
							</dl>
							<dl v-if="user.birthday" class="field">
								<dt class="name"><i class="ti ti-cake ti-fw"></i> {{ i18n.ts.birthday }}</dt>
								<dd class="value">{{ user.birthday.replace('-', '/').replace('-', '/') }} ({{ i18n.tsx.yearsOld({ age }) }})</dd>
							</dl>
							<dl class="field">
								<dt class="name"><i class="ti ti-calendar ti-fw"></i> {{ i18n.ts.registeredDate }}</dt>
								<dd class="value">{{ dateString(user.createdAt) }} (<MkTime :time="user.createdAt"/>)</dd>
							</dl>
							<!-- 离线时才有值；与在线状态一起实时推送，下线后立即显示，重新上线后立即隐藏。 -->
							<dl v-if="user.lastActiveAt && user.onlineStatus === 'offline'" class="field">
								<dt class="name"><i class="ti ti-clock ti-fw" aria-hidden="true"></i> {{ i18n.ts.lastActiveDate }}</dt>
								<dd class="value"><MkTime :time="user.lastActiveAt"/></dd>
							</dl>
							<dl v-for="(field, i) in user.fields" :key="`custom-${i}`" class="field">
								<dt class="name">
									<Mfm :text="field.name" :author="user" :plain="true" :colored="false" class="_selectable"/>
								</dt>
								<dd class="value">
									<Mfm :text="field.value" :author="user" :colored="false" class="_selectable"/>
									<i v-if="user.verifiedLinks.includes(field.value)" v-tooltip:dialog="i18n.ts.verifiedLink" class="ti ti-circle-check" :class="$style.verifiedLink"></i>
								</dd>
							</dl>
						</div>
						<div class="status">
							<MkA :to="userPage(user, 'notes')">
								<b>{{ number(user.notesCount) }}</b>
								<span>{{ i18n.ts.notes }}</span>
							</MkA>
							<MkA v-if="isFollowingVisibleForMe(user)" :to="userPage(user, 'following')">
								<b>{{ number(user.followingCount) }}</b>
								<span>{{ i18n.ts.following }}</span>
							</MkA>
							<MkA v-if="isFollowersVisibleForMe(user)" :to="userPage(user, 'followers')">
								<b>{{ number(user.followersCount) }}</b>
								<span>{{ i18n.ts.followers }}</span>
							</MkA>
						</div>
					</div>
				</div>

				<MkInfo v-if="blockLabel">{{ i18n.ts.blockedContent }}</MkInfo>
				<div v-else class="contents _gaps _cardStack">
					<div v-if="user.pinnedNotes.length > 0" class="_gaps _cardStack">
						<MkNote v-for="note in user.pinnedNotes" :key="note.id" class="note _panel" :note="note" :pinned="true"/>
					</div>
					<template v-if="narrow">
						<MkLazy>
							<XActivity :key="user.id" :user="user"/>
						</MkLazy>
					</template>
					<div v-if="!disableNotes">
						<MkLazy>
							<XTimeline ref="timelineEl" :user="user"/>
						</MkLazy>
					</div>
				</div>
			</div>
			<div v-if="!narrow && !blockLabel" class="sub _gaps _cardStack" style="container-type: inline-size;">
				<XActivity :key="user.id" :user="user"/>
			</div>
		</div>
	</div>
</component>
</template>

<script lang="ts" setup>
import { defineAsyncComponent, computed, inject, onActivated, onDeactivated, onMounted, watch, ref, useTemplateRef } from 'vue';
import * as Misskey from 'misskey-js';
import MkNote from '@/components/MkNote.vue';
import MkFollowButton from '@/components/MkFollowButton.vue';
import MkAccountMoved from '@/components/MkAccountMoved.vue';
import MkFukidashi from '@/components/MkFukidashi.vue';
import MkRemoteCaution from '@/components/MkRemoteCaution.vue';
import MkOmit from '@/components/MkOmit.vue';
import MkInfo from '@/components/MkInfo.vue';
import MkUserRoles from '@/components/MkUserRoles.vue';
import MkUserNameGroup from '@/components/MkUserNameGroup.vue';
import { getUserMenu } from '@/utility/get-user-menu.js';
import number from '@/filters/number.js';
import { userPage } from '@@/js/user.js';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { $i } from '@/i.js';
import { dateString } from '@/filters/date.js';
import { confetti } from '@/utility/confetti.js';
import { isFollowingVisibleForMe, isFollowersVisibleForMe } from '@/utility/isFfVisibleForMe.js';
import { useRouter } from '@/router.js';
import { getStaticImageUrl } from '@/utility/media-proxy.js';
import MkSparkle from '@/components/MkSparkle.vue';
import { prefer } from '@/preferences.js';
import MkPullToRefresh from '@/components/MkPullToRefresh.vue';
import { isBirthday } from '@/utility/is-birthday.js';
import { getUserBlockingState } from '@/utility/user-blocking.js';
import { useUserStatistics } from '@/composables/use-user-statistics.js';
import { useUserStatisticsVisibility } from '@/composables/use-user-statistics-visibility.js';
import { useUserRemarkEditor } from '@/composables/use-user-remark-editor.js';
import { DI } from '@/di.js';
import type XTimeline_TypeReferenceOnly from './index.timeline.vue';

function calcAge(birthdate: string): number {
	const date = new Date(birthdate);
	const now = new Date();

	let yearDiff = now.getFullYear() - date.getFullYear();
	const monthDiff = now.getMonth() - date.getMonth();
	const pastDate = now.getDate() < date.getDate();

	if (monthDiff < 0 || (monthDiff === 0 && pastDate)) {
		yearDiff--;
	}

	return yearDiff;
}

const XActivity = defineAsyncComponent(() => import('./index.activity.vue'));
const XTimeline = defineAsyncComponent(() => import('./index.timeline.vue'));

const props = withDefaults(defineProps<{
	user: Misskey.entities.UserDetailed;
	singleColumn?: boolean;
	/** Refetches the user in place. Supplied by the parent page. */
	refreshUser?: () => Promise<void>;
	/** Test only; MkNotesTimeline currently causes problems in vitest */
	disableNotes?: boolean;
}>(), {
	singleColumn: false,
	refreshUser: undefined,
	disableNotes: false,
});

const router = useRouter();

const user = ref(props.user);
const pageActive = inject(DI.pageActive, ref(true));
const activated = ref(true);
onActivated(() => { activated.value = true; });
onDeactivated(() => { activated.value = false; });
const remarkEditor = useUserRemarkEditor(() => user.value.id, () => activated.value && pageActive.value);
const { name: remarkName, loading: remarkLoading, failed: remarkFailed, saving: remarkSaving, edit: editRemarkName } = remarkEditor;
watch(() => props.user, value => {
	user.value = value;
});
// 本页内拉黑或取消拉黑后立即更新；对方拉黑我的状态以资料为准。
const blockLabel = computed(() => {
	if (!$i || $i.id === user.value.id) return null;
	if (getUserBlockingState(user.value.id) ?? user.value.isBlocking) return i18n.ts.youBlockedThisUser;
	return user.value.isBlocked ? i18n.ts.blockedYou : null;
});
const narrow = ref<null | boolean>(props.singleColumn ? true : null);
const rootEl = useTemplateRef('rootEl');
useUserStatistics(user, { active: useUserStatisticsVisibility(rootEl) });
const timelineEl = useTemplateRef<InstanceType<typeof XTimeline_TypeReferenceOnly>>('timelineEl');
const bannerUrl = computed(() => props.user.bannerUrl == null ? null
	: prefer.s.disableShowingAnimatedImages ? getStaticImageUrl(props.user.bannerUrl) : props.user.bannerUrl);

const age = computed(() => {
	return props.user.birthday ? calcAge(props.user.birthday) : NaN;
});

function menu(ev: PointerEvent) {
	const actions = remarkEditor.captureActions();
	const { menu, cleanup } = getUserMenu(user.value, router, {
		profileRemark: {
			name: remarkName.value,
			busy: remarkLoading.value || remarkSaving.value,
			failed: remarkFailed.value,
			edit: actions.edit,
			retry: actions.retry,
		},
	});
	os.popupMenu(menu, ev.currentTarget ?? ev.target).finally(cleanup);
}

// ここでは失敗は握りつぶす（Pull to Refreshがもどらなくなるので）
async function reload() {
	await Promise.allSettled([
		props.refreshUser?.(),
		timelineEl.value?.reload(),
	]);
}

onMounted(() => {
	narrow.value = props.singleColumn || rootEl.value!.clientWidth < 1000;

	if (isBirthday(user.value)) {
		confetti({
			duration: 1000 * 4,
		});
	}
});
</script>

<style lang="scss" scoped>
.ftskorzw {

	> .main {

		> .punished {
			font-size: 0.8em;
			padding: var(--MI-cardPadding);
		}

		> .profile {

			> .main {
				position: relative;
				overflow: clip;

				> .banner-container {
					position: relative;
					--bannerHeight: 250px;
					height: var(--bannerHeight);
					overflow: clip;

					> .banner {
						width: 100%;
						height: 100%;
						background-color: var(--MI-userBannerBg);

						> .banner-image {
							display: block;
							width: 100%;
							height: 100%;
							background-size: cover;
							background-repeat: no-repeat;
							background-position: center;
						}
					}

					> .fade {
						position: absolute;
						bottom: 0;
						left: 0;
						width: 100%;
						height: 78px;
						background: linear-gradient(transparent, rgba(#000, 0.7));
					}

					> .followed {
						position: absolute;
						top: 12px;
						left: 12px;
						padding: 4px 8px;
						color: #fff;
						background: rgba(0, 0, 0, 0.7);
						font-size: 0.85em;
						border-radius: 6px;
					}

					> .actions {
						position: absolute;
						top: 12px;
						right: 12px;
						display: flex;
						align-items: center;
						-webkit-backdrop-filter: var(--MI-blur, blur(8px));
						backdrop-filter: var(--MI-blur, blur(8px));
						background: rgba(0, 0, 0, 0.2);
						padding: 8px;
						border-radius: 24px;

						> .menu {
							display: grid;
							place-items: center;
							height: 31px;
							width: 31px;
							color: #fff;
							text-shadow: 0 0 8px #000;
							font-size: 16px;
						}

						> .koudoku {
							margin-left: 4px;
						}
					}

					> .title {
						position: absolute;
						bottom: 0;
						left: 0;
						width: 100%;
						padding: 0 0 8px 154px;
						box-sizing: border-box;
						color: #fff;

						> .name {
							margin: -10px;
							padding: 10px;
							line-height: 32px;
							font-weight: bold;
							font-size: 1.8em;
						}

						> .bottom {
							display: flex;
							align-items: center;
							gap: var(--MI-userIdentityGap);
							> * {
								display: inline-block;
								line-height: 20px;
								opacity: 0.8;

								&.username {
									font-weight: bold;
								}
							}
						}
					}
				}

				> .title {
					display: none;
					text-align: center;
					padding: 50px var(--MI-cardPadding) var(--MI-cardPadding);
					font-weight: bold;
					border-bottom: var(--MI-divider);

					> .bottom {
						display: flex;
						align-items: center;
						justify-content: center;
						gap: var(--MI-userIdentityGap);
						color: var(--MI_THEME-fgTransparentWeak);
						> * {
							display: inline-block;
						}
					}
				}

				> .avatar {
					display: block;
					position: absolute;
					top: 170px;
					left: 16px;
					z-index: 2;
					width: 120px;
					height: 120px;
					box-shadow: 1px 1px 3px rgba(#000, 0.2);
				}

				> .followedMessage {
					padding: var(--MI-cardPadding) var(--MI-cardPadding) 0 154px;

					> .fukidashi {
						display: block;
						--fukidashi-bg: color-mix(in srgb, var(--MI_THEME-accent), var(--MI_THEME-panel) 85%);
						--fukidashi-radius: 16px;
						font-size: 0.9em;

						.messageHeader {
							color: var(--MI_THEME-fgTransparentWeak);
							font-size: 0.85em;
						}
					}
				}

				> .description {
					padding: var(--MI-cardPadding) var(--MI-cardPadding) var(--MI-cardPadding) 154px;
					font-size: 0.95em;

					.empty {
						margin: 0;
						opacity: 0.5;
					}
				}

				> .fields {
					padding: 8px var(--MI-cardPadding);
					font-size: 0.9em;
					border-top: var(--MI-divider);

					> .field {
						display: flex;
						gap: 16px;
						padding: 6px 0;
						margin: 0;
						align-items: center;

						> .name {
							flex-shrink: 0;
							width: 30%;
							min-width: 0;
							overflow: hidden;
							white-space: nowrap;
							text-overflow: ellipsis;
							font-weight: bold;
							text-align: left;
							opacity: 0.85;
						}

						> .value {
							flex: 1;
							min-width: 0;
							overflow: hidden;
							white-space: nowrap;
							text-overflow: ellipsis;
							margin: 0;
						}
					}
				}

				> .status {
					display: flex;
					padding: var(--MI-cardPadding);
					border-top: var(--MI-divider);

					> a, > div {
						flex: 1;
						min-width: 0;
						text-align: center;
						overflow-wrap: anywhere;

						&.active {
							color: var(--MI_THEME-accent);
						}

						&:hover {
							text-decoration: none;
						}

						> b {
							display: block;
							line-height: 16px;
						}

						> span {
							font-size: 85%;
						}
					}
				}
			}
		}

		> .contents {
			> .content {
				margin-bottom: var(--MI-margin);
			}
		}
	}

	&.wide {
		display: flex;
		width: 100%;

		> .main {
			width: 100%;
			min-width: 0;
		}

		> .sub {
			max-width: 350px;
			min-width: 350px;
			margin-left: var(--MI-margin);
		}
	}
}

@container (max-width: 500px) {
	.ftskorzw {
		> .main {
			> .profile > .main {
				> .banner-container {
					--bannerHeight: 140px;
					height: var(--bannerHeight);

					> .fade {
						display: none;
					}

					> .title {
						display: none;
					}
				}

				> .title {
					display: block;
				}

				> .avatar {
					top: 90px;
					left: 0;
					right: 0;
					width: 92px;
					height: 92px;
					margin: auto;
				}

				> .followedMessage {
					padding: var(--MI-cardPadding) var(--MI-cardPadding) 0;
				}

				> .description {
					padding: var(--MI-cardPadding);
					text-align: center;
				}

				> .fields {
					padding: 16px var(--MI-cardPadding);
				}

				> .status {
					padding: var(--MI-cardPadding);
				}
			}

			> .contents {
				> .nav {
					font-size: 80%;
				}
			}
		}
	}
}
</style>

<style lang="scss" module>
.bannerUserInfo {
	display: flex;
	align-items: center;
	min-height: 28px;

	> * {
		flex-shrink: 0;
		white-space: nowrap;
	}

	> .bannerUsername {
		flex-shrink: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
}

.nameRow {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--MI-userIdentityGap);
	line-height: 1.5;
}

.centeredNameRow {
	justify-content: center;
}

.displayName {
	flex: 0 1 auto;
	min-width: 0;
	max-width: 100%;
	overflow: hidden;
	text-overflow: ellipsis;
}

.profileName > .remark {
	display: block;
	flex: 0 1 auto;
	min-width: 0;
	max-width: 100%;
	color: inherit;
	font: inherit;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

:global(.banner-container) .displayName {
	text-shadow: 0 1px 4px var(--MI_THEME-shadow);
}

.tl {
	background: var(--MI_THEME-bg);
	border-radius: var(--MI-radius);
	overflow: clip;
}

.verifiedLink {
	margin-left: 4px;
	color: var(--MI_THEME-success);
}

</style>
