/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { defineAsyncComponent, defineComponent, h } from 'vue';
import type { AsyncComponentLoader } from 'vue';
import type { RouteDef } from '@/lib/nirax.js';
import { $i, iAmAdmin, iAmModerator } from '@/i.js';
import { instance } from '@/instance.js';
import MkError from '@/pages/_error_.vue';
import PageTimeline from '@/pages/timeline.vue';
import ArticleLayout from '@/pages/articles/index.vue';
import TimelineLayout from '@/pages/timeline/index.vue';

export const page = (loader: AsyncComponentLoader) => defineAsyncComponent({
	loader: loader,
	errorComponent: MkError,
});

function chatPage(...args: Parameters<typeof page>) {
	return $i?.policies.chatAvailability !== 'unavailable' ? page(...args) : page(() => import('@/pages/not-found.vue'));
}

const chatRoomPage = chatPage(() => import('@/pages/chat/room.vue'));
const canManageCustomEmojis = !!($i && ($i.isAdmin || $i.policies.canManageCustomEmojis));
const canManageAvatarDecorations = !!($i && ($i.isAdmin || $i.policies.canManageAvatarDecorations));

const FlashIndex = page(() => import('@/pages/flash/flash-index.vue'));

// 分类属于叶路由，不读取可能已切走的全局当前路由。
function flashDirectoryPage(directory: 'featured' | 'latest' | 'search' | 'my' | 'liked') {
	return defineComponent((_, { attrs }) => () => h(FlashIndex, { ...attrs, directory }), { inheritAttrs: false });
}

export const ROUTE_DEF = [{
	// 个人中心：外层保留左侧菜单，只切换右侧页面。
	name: 'my',
	path: '/my',
	component: page(() => import('@/pages/my/index.vue')),
	loginRequired: true,
	children: [{
		path: '/content/notes', name: 'my-notes', component: page(() => import('@/pages/my/notes.vue')),
	}, {
		path: '/content/articles', name: 'my-articles', component: page(() => import('@/pages/my/articles.vue')),
	}, {
		path: '/content/gallery', name: 'my-gallery', component: page(() => import('@/pages/my/gallery.vue')),
	}, {
		path: '/content/flashs', name: 'my-flashs', component: page(() => import('@/pages/my/flashs.vue')),
	}, {
		path: '/content/activity', redirect: '/my',
	}, {
		path: '/wallet/transactions', name: 'transactions', component: page(() => import('@/pages/user/wallet.transactions.vue')),
	}, {
		path: '/wallet/red-packets', name: 'red-packets', component: page(() => import('@/pages/user/wallet.red-packets.vue')),
	}, {
		path: '/wallet/transfers', name: 'transfers', component: page(() => import('@/pages/user/wallet.transfers.vue')),
	}, {
		path: '/wallet', name: 'wallet', component: page(() => import('@/pages/user/wallet.overview.vue')),
	}, {
		path: '/products/new', name: 'products-new', component: page(() => import('@/pages/product-edit.vue')),
	}, {
		path: '/products/:productId/edit', name: 'products', component: page(() => import('@/pages/product-edit.vue')),
	}, {
		path: '/products', name: 'products', component: page(() => import('@/pages/products-manage.vue')),
	}, {
		path: '/orders', name: 'orders', component: page(() => import('@/pages/orders.vue')),
	}, {
		path: '/sales', name: 'sales', component: page(() => import('@/pages/my/sales.vue')),
	}, {
		path: '/drive/file/:fileId', name: 'drive', component: page(() => import('@/pages/drive.file.vue')),
		query: { tab: 'initialTab' },
		reuseOnPropsChange: ['initialTab'],
	}, {
		path: '/drive', name: 'drive', component: page(() => import('@/pages/drive.vue')),
		children: [{
			path: '/folder/:folder', component: page(() => import('@/pages/drive.files.vue')),
		}, {
			path: '/', component: page(() => import('@/pages/drive.files.vue')),
		}],
	}, {
		path: '/favorites', name: 'favorites', component: page(() => import('@/pages/favorites.vue')),
	}, {
		path: '/clips', name: 'clips', component: page(() => import('@/pages/my-clips/index.vue')),
	}, {
		path: '/lists/:listId', name: 'lists', component: page(() => import('@/pages/my-lists/list.vue')),
	}, {
		path: '/lists', name: 'lists', component: page(() => import('@/pages/my-lists/index.vue')),
	}, {
		path: '/antennas/create', name: 'antennas', component: page(() => import('@/pages/my-antennas/create.vue')),
	}, {
		path: '/antennas/:antennaId', name: 'antennas', component: page(() => import('@/pages/my-antennas/edit.vue')),
	}, {
		path: '/antennas', name: 'antennas', component: page(() => import('@/pages/my-antennas/index.vue')),
	}, {
		path: '/benefits', name: 'benefits', component: page(() => import('@/pages/benefits.vue')),
	}, {
		path: '/achievements', name: 'achievements', component: page(() => import('@/pages/my/achievements.vue')),
	}, {
		path: '/menu', component: page(() => import('@/pages/_empty_.vue')),
	}, {
		path: '/', name: 'home', component: page(() => import('@/pages/my/home.vue')),
	}],
}, {
	path: '/orders/:orderId/result',
	component: page(() => import('@/pages/purchase-result.vue')),
	loginRequired: true,
}, {
	path: '/products/:productId',
	name: 'shop',
	component: page(() => import('@/pages/shop.vue')),
	loginRequired: true,
	reuseOnPropsChange: ['productId'],
}, {
	path: '/shop',
	name: 'shop',
	component: page(() => import('@/pages/shop.vue')),
	loginRequired: true,
}, {
	path: '/community-ranking',
	name: 'community-ranking',
	component: page(() => import('@/pages/community-ranking.vue')),
	query: { type: 'type' },
	reuseOnPropsChange: ['type'],
}, {
	path: '/checkin',
	name: 'checkin',
	component: page(() => import('@/pages/checkin.vue')),
	loginRequired: true,
}, {
	name: 'index',
	path: '/',
	component: !$i && instance.requireSetup ? page(() => import('@/pages/welcome.vue')) : ArticleLayout,
	children: [{
		path: '/',
		component: page(() => import('@/pages/articles/list.vue')),
		query: { tab: 'tab' },
		reuseOnPropsChange: ['tab'],
	}, {
		path: '/articles/category/:categoryId',
		component: page(() => import('@/pages/articles/list.vue')),
		query: { tab: 'tab' },
		reuseOnPropsChange: ['tab'],
	}, {
		path: '/articles/tag/:tag',
		component: page(() => import('@/pages/articles/list.vue')),
		query: { tab: 'tab' },
		reuseOnPropsChange: ['tab'],
	}],
}, {
	path: '/articles/new',
	component: page(() => import('@/pages/articles/editor.vue')),
	query: { draftKey: 'draft', cloudDraftId: 'cloudDraft' },
	loginRequired: true,
}, {
	path: '/articles/edit/:articleId',
	component: page(() => import('@/pages/articles/editor.vue')),
	query: { draftKey: 'draft', cloudDraftId: 'cloudDraft' },
	loginRequired: true,
}, {
	name: 'article',
	path: '/articles/:articleId',
	component: page(() => import('@/pages/articles/article.vue')),
}, {
	path: '/compose',
	component: page(() => import('@/pages/compose.vue')),
	loginRequired: true,
}, {
	path: '/timeline',
	component: TimelineLayout,
	children: [{
		path: '/:initialTab?',
		component: PageTimeline,
		reuseOnPropsChange: ['initialTab'],
	}],
}, {
	path: '/@:username/pages/:pageName(*)',
	component: page(() => import('@/pages/page.vue')),
}, {
	path: '/@:acct/following',
	component: page(() => import('@/pages/user/following.vue')),
}, {
	path: '/@:acct/followers',
	component: page(() => import('@/pages/user/followers.vue')),
}, {
	path: '/@:acct/raw',
	component: page(() => import('@/pages/not-found.vue')),
}, {
	name: 'user',
	path: '/@:acct',
	component: page(() => import('@/pages/user/index.vue')),
	children: [{
		path: '/:page?',
		component: page(() => import('@/pages/user/content.vue')),
		reuseOnPropsChange: ['page'],
	}],
}, {
	name: 'note',
	path: '/notes/:noteId',
	component: page(() => import('@/pages/note.vue')),
}, {
	name: 'list',
	path: '/list/:listId',
	component: page(() => import('@/pages/list.vue')),
}, {
	path: '/clips/:clipId',
	component: page(() => import('@/pages/clip.vue')),
}, {
	name: 'chat',
	path: '/chat',
	component: chatPage(() => import('@/pages/chat/index.vue')),
	loginRequired: true,
	children: [{
		path: '/',
		name: 'chat-home',
		component: chatPage(() => import('@/pages/chat/home.vue')),
	}, {
		path: '/groups',
		name: 'chat-groups',
		component: chatPage(() => import('@/pages/chat/home.vue')),
	}, {
		path: '/search',
		name: 'chat-search',
		component: chatPage(() => import('@/pages/chat/home.vue')),
	}, {
		path: '/invitations',
		name: 'chat-invitations',
		component: chatPage(() => import('@/pages/chat/home.vue')),
	}, {
		path: '/joining-rooms',
		name: 'chat-joining-rooms',
		component: chatPage(() => import('@/pages/chat/home.vue')),
	}, {
		path: '/owned-rooms',
		name: 'chat-owned-rooms',
		component: chatPage(() => import('@/pages/chat/home.vue')),
	}, {
		path: '/user/:userId',
		name: 'chat-user',
		component: chatRoomPage,
	}, {
		path: '/room/:roomId/members',
		name: 'chat-room-members',
		component: chatPage(() => import('@/pages/chat/room.members-page.vue')),
	}, {
		path: '/room/:roomId/announcement',
		name: 'chat-room-announcement',
		component: chatPage(() => import('@/pages/chat/room.announcement-page.vue')),
	}, {
		path: '/room/:roomId',
		name: 'chat-room',
		component: chatRoomPage,
	}, {
		path: '/messages/:messageId',
		name: 'chat-message',
		component: chatPage(() => import('@/pages/chat/message.vue')),
	}],
}, {
	path: '/instance-info/:host',
	component: page(() => import('@/pages/instance-info.vue')),
}, {
	name: 'settings',
	path: '/settings',
	component: page(() => import('@/pages/settings/index.vue')),
	loginRequired: true,
	children: [{
		path: '/profile',
		name: 'profile',
		component: page(() => import('@/pages/settings/profile.vue')),
	}, {
		path: '/avatar-decoration',
		name: 'avatarDecoration',
		component: page(() => import('@/pages/settings/avatar-decoration.vue')),
	}, {
		path: '/role-badges',
		name: 'roleBadges',
		component: page(() => import('@/pages/settings/role-badges.vue')),
	}, {
		path: '/privacy',
		name: 'privacy',
		component: page(() => import('@/pages/settings/privacy.vue')),
	}, {
		path: '/emoji-palette',
		name: 'emoji-palette',
		component: page(() => import('@/pages/settings/emoji-palette.vue')),
	}, {
		path: '/drive',
		name: 'drive',
		component: page(() => import('@/pages/settings/drive.vue')),
	}, {
		path: '/drive/cleaner',
		name: 'drive',
		component: page(() => import('@/pages/settings/drive-cleaner.vue')),
	}, {
		path: '/notifications',
		name: 'notifications',
		component: page(() => import('@/pages/settings/notifications.vue')),
	}, {
		path: '/email',
		name: 'email',
		component: page(() => import('@/pages/settings/email.vue')),
	}, {
		path: '/security',
		name: 'security',
		component: page(() => import('@/pages/settings/security.vue')),
	}, {
		path: '/preferences',
		name: 'preferences',
		component: page(() => import('@/pages/settings/preferences.vue')),
	}, {
		path: '/theme/install',
		name: 'theme',
		component: page(() => import('@/pages/settings/theme.install.vue')),
	}, {
		path: '/theme/manage',
		name: 'theme',
		component: page(() => import('@/pages/settings/theme.manage.vue')),
	}, {
		path: '/theme/editor',
		name: 'theme',
		component: page(() => import('@/pages/settings/theme.editor.vue')),
	}, {
		path: '/theme',
		name: 'theme',
		component: page(() => import('@/pages/settings/theme.vue')),
	}, {
		path: '/navbar',
		name: 'navbar',
		component: page(() => import('@/pages/settings/navbar.vue')),
	}, {
		path: '/statusbar',
		name: 'statusbar',
		component: page(() => import('@/pages/settings/statusbar.vue')),
	}, {
		path: '/sounds',
		name: 'sounds',
		component: page(() => import('@/pages/settings/sounds.vue')),
	}, {
		path: '/plugin/install',
		name: 'plugin',
		component: page(() => import('@/pages/settings/plugin.install.vue')),
	}, {
		path: '/plugin',
		name: 'plugin',
		component: page(() => import('@/pages/settings/plugin.vue')),
	}, {
		path: '/account-data',
		name: 'account-data',
		component: page(() => import('@/pages/settings/account-data.vue')),
	}, {
		path: '/mute-block',
		name: 'mute-block',
		component: page(() => import('@/pages/settings/mute-block.vue')),
	}, {
		path: '/connect',
		name: 'connect',
		component: page(() => import('@/pages/settings/connect.vue')),
	}, {
		path: '/apps',
		name: 'apps',
		component: page(() => import('@/pages/settings/apps.vue')),
	}, {
		path: '/webhook/edit/:webhookId',
		name: 'connect',
		component: page(() => import('@/pages/settings/webhook.edit.vue')),
	}, {
		path: '/webhook/new',
		name: 'connect',
		component: page(() => import('@/pages/settings/webhook.new.vue')),
	}, {
		path: '/deck',
		name: 'deck',
		component: page(() => import('@/pages/settings/deck.vue')),
	}, {
		path: '/custom-css',
		name: 'custom-css',
		component: page(() => import('@/pages/settings/custom-css.vue')),
	}, {
		path: '/profiles',
		name: 'profiles',
		component: page(() => import('@/pages/settings/profiles.vue')),
	}, {
		path: '/accounts',
		name: 'accounts',
		component: page(() => import('@/pages/settings/accounts.vue')),
	}, {
		path: '/registry/keys/:domain/:path(*)?',
		name: 'other',
		component: page(() => import('@/pages/registry.keys.vue')),
	}, {
		path: '/registry/value/:domain/:path(*)?',
		name: 'other',
		component: page(() => import('@/pages/registry.value.vue')),
	}, {
		path: '/registry',
		name: 'other',
		component: page(() => import('@/pages/registry.vue')),
	}, {
		path: '/other',
		name: 'other',
		component: page(() => import('@/pages/settings/other.vue')),
	}, {
		path: '/',
		component: page(() => import('@/pages/_empty_.vue')),
	}],
}, {
	path: '/reset-password/:token?',
	component: page(() => import('@/pages/reset-password.vue')),
}, {
	path: '/signup-complete/:code',
	component: page(() => import('@/pages/signup-complete.vue')),
}, {
	path: '/usage-notes',
	component: page(() => import('@/pages/usage-notes.vue')),
}, {
	path: '/privacy-policy',
	component: page(() => import('@/pages/privacy-policy.vue')),
}, {
	path: '/terms-of-service',
	component: page(() => import('@/pages/terms-of-service.vue')),
}, {
	path: '/verify-email/:code',
	component: page(() => import('@/pages/verify-email.vue')),
}, {
	path: '/announcements',
	component: page(() => import('@/pages/announcements.vue')),
}, {
	path: '/announcements/:announcementId',
	component: page(() => import('@/pages/announcement.vue')),
}, {
	path: '/about',
	component: page(() => import('@/pages/about.vue')),
}, {
	path: '/contact',
	component: page(() => import('@/pages/contact.vue')),
}, {
	path: '/feedback',
	component: page(() => import('@/pages/feedback.vue')),
}, {
	path: '/invite',
	name: 'invite',
	component: page(() => import('@/pages/invite.vue')),
}, {
	path: '/ads',
	component: page(() => import('@/pages/ads.vue')),
}, {
	path: '/user-tags/:tag',
	component: page(() => import('@/pages/user-tag.vue')),
}, {
	path: '/search',
	component: page(() => import('@/pages/search.vue')),
	reuseOnPropsChange: ['query', 'type'],
	query: {
		q: 'query',
		type: 'type',
	},
}, {
	// Legacy Compatibility
	path: '/authorize-follow',
	redirect: '/lookup',
	loginRequired: true,
}, {
	// Mastodon Compatibility
	path: '/authorize_interaction',
	redirect: '/lookup',
	loginRequired: true,
}, {
	path: '/lookup',
	component: page(() => import('@/pages/lookup.vue')),
	loginRequired: true,
}, {
	path: '/share',
	component: page(() => import('@/pages/share.vue')),
	loginRequired: true,
}, {
	path: '/api-console',
	component: page(() => import('@/pages/api-console.vue')),
	loginRequired: true,
}, {
	path: '/scratchpad',
	component: page(() => import('@/pages/scratchpad.vue')),
}, {
	path: '/preview',
	component: page(() => import('@/pages/preview.vue')),
}, {
	path: '/auth/:token',
	component: page(() => import('@/pages/auth.vue')),
}, {
	path: '/miauth/:session',
	component: page(() => import('@/pages/miauth.vue')),
	query: {
		callback: 'callback',
		name: 'name',
		icon: 'icon',
		permission: 'permission',
	},
}, {
	path: '/oauth/authorize',
	component: page(() => import('@/pages/oauth.vue')),
}, {
	path: '/tags/:tag',
	component: page(() => import('@/pages/tag.vue')),
}, {
	path: '/pages/new',
	component: page(() => import('@/pages/page-editor/page-editor.vue')),
	loginRequired: true,
}, {
	path: '/pages/edit/:initPageId',
	component: page(() => import('@/pages/page-editor/page-editor.vue')),
	loginRequired: true,
}, {
	// 左侧菜单项各有独立子路由，外框不随子页面重建
	path: '/pages',
	component: page(() => import('@/pages/pages-layout.vue')),
	children: [{
		path: '/my',
		name: 'my',
		component: page(() => import('@/pages/pages.vue')),
	}, {
		path: '/liked',
		name: 'liked',
		component: page(() => import('@/pages/pages.vue')),
	}, {
		path: '/',
		name: 'featured',
		component: page(() => import('@/pages/pages.vue')),
	}],
}, {
	path: '/play/:id/edit',
	component: page(() => import('@/pages/flash/flash-edit.vue')),
	loginRequired: true,
}, {
	path: '/play/new',
	component: page(() => import('@/pages/flash/flash-edit.vue')),
	loginRequired: true,
}, {
	// 子路径写死并排在 /play/:id 前面，其余路径仍按作品 ID 解析
	path: '/play',
	component: page(() => import('@/pages/flash/flash-layout.vue')),
	children: [{
		path: '/search',
		component: flashDirectoryPage('search'),
		query: { q: 'query', sort: 'sort' },
	}, {
		path: '/latest',
		component: flashDirectoryPage('latest'),
	}, {
		path: '/my',
		component: flashDirectoryPage('my'),
	}, {
		path: '/liked',
		component: flashDirectoryPage('liked'),
		query: { q: 'query' },
	}, {
		path: '/',
		component: flashDirectoryPage('featured'),
	}, {
		path: '/:id',
		component: flashDirectoryPage('featured'),
		reuseOnPropsChange: ['id'],
	}],
}, {
	path: '/gallery/:postId/edit',
	component: page(() => import('@/pages/gallery/edit.vue')),
	loginRequired: true,
}, {
	path: '/gallery/new',
	component: page(() => import('@/pages/gallery/edit.vue')),
	loginRequired: true,
}, {
	// 同 /play，子路径排在 /gallery/:postId 前面
	path: '/gallery',
	component: page(() => import('@/pages/gallery/layout.vue')),
	children: [{
		path: '/liked',
		name: 'liked',
		component: page(() => import('@/pages/gallery/index.vue')),
	}, {
		path: '/my',
		name: 'my',
		component: page(() => import('@/pages/gallery/index.vue')),
	}, {
		path: '/',
		name: 'explore',
		component: page(() => import('@/pages/gallery/index.vue')),
	}],
}, {
	path: '/gallery/:postId',
	component: page(() => import('@/pages/gallery/post.vue')),
}, {
	path: '/channels/:channelId/edit',
	component: page(() => import('@/pages/channel-editor.vue')),
	loginRequired: true,
}, {
	path: '/channels/:channelId/members',
	component: page(() => import('@/pages/channel-members.vue')),
}, {
	path: '/channels/new',
	component: page(() => import('@/pages/channel-editor.vue')),
	loginRequired: true,
}, {
	// 子路径写死，避免与 /channels/:channelId 冲突；结构同设置页，外框不随子页面重建
	path: '/channels',
	component: page(() => import('@/pages/channels/index.vue')),
	children: [{
		path: '/search',
		name: 'search',
		component: page(() => import('@/pages/channels/search.vue')),
		query: { q: 'query', type: 'type' },
	}, {
		path: '/favorites',
		name: 'favorites',
		component: page(() => import('@/pages/channels/favorites.vue')),
	}, {
		path: '/following',
		name: 'following',
		component: page(() => import('@/pages/channels/following.vue')),
	}, {
		path: '/owned',
		name: 'owned',
		component: page(() => import('@/pages/channels/owned.vue')),
	}, {
		path: '/',
		name: 'featured',
		component: page(() => import('@/pages/channels/featured.vue')),
	}],
}, {
	path: '/channels/:channelId',
	component: page(() => import('@/pages/channel.vue')),
}, {
	path: '/custom-emojis-manager',
	component: canManageCustomEmojis ? page(() => import('@/pages/custom-emojis-manager.vue')) : page(() => import('@/pages/not-found.vue')),
	notFound: !canManageCustomEmojis,
	loginRequired: true,
}, {
	path: '/avatar-decorations',
	name: 'avatarDecorations',
	component: canManageAvatarDecorations ? page(() => import('@/pages/avatar-decorations.vue')) : page(() => import('@/pages/not-found.vue')),
	notFound: !canManageAvatarDecorations,
	loginRequired: true,
}, {
	path: '/install-extentions',
	redirect: '/install-extensions',
	loginRequired: true,
}, {
	path: '/install-extensions',
	component: page(() => import('@/pages/install-extensions.vue')),
	loginRequired: true,
}, {
	path: '/admin',
	component: iAmModerator ? page(() => import('@/pages/admin/index.vue')) : page(() => import('@/pages/not-found.vue')),
	notFound: !iAmModerator,
	children: [{
		path: '/overview',
		name: 'overview',
		component: page(() => import('@/pages/admin/overview.vue')),
	}, {
		path: '/charts',
		name: 'charts',
		component: page(() => import('@/pages/admin/charts.vue')),
	}, {
		path: '/users',
		name: 'users',
		component: page(() => import('@/pages/admin/users.vue')),
	}, {
		path: '/user/:userId',
		name: 'users',
		component: page(() => import('@/pages/admin-user.vue')),
	}, {
		path: '/file/:fileId',
		name: 'files',
		component: page(() => import('@/pages/admin-file.vue')),
	}, {
		path: '/wallet',
		name: 'wallet',
		component: iAmAdmin ? page(() => import('@/pages/admin/wallet.vue')) : page(() => import('@/pages/not-found.vue')),
		notFound: !iAmAdmin,
	}, {
		path: '/benefits',
		name: 'benefits',
		component: iAmAdmin ? page(() => import('@/pages/admin/redemption-codes.vue')) : page(() => import('@/pages/not-found.vue')),
		notFound: !iAmAdmin,
	}, {
		path: '/emojis',
		name: 'emojis',
		component: canManageCustomEmojis ? page(() => import('@/pages/custom-emojis-manager.vue')) : page(() => import('@/pages/not-found.vue')),
		notFound: !canManageCustomEmojis,
	}, {
		path: '/emojis2',
		name: 'emojis2',
		component: canManageCustomEmojis ? page(() => import('@/pages/admin/custom-emojis-manager2.vue')) : page(() => import('@/pages/not-found.vue')),
		notFound: !canManageCustomEmojis,
	}, {
		path: '/avatar-decorations',
		name: 'avatarDecorations',
		component: canManageAvatarDecorations ? page(() => import('@/pages/avatar-decorations.vue')) : page(() => import('@/pages/not-found.vue')),
		notFound: !canManageAvatarDecorations,
	}, {
		path: '/federation-job-queue',
		name: 'federationJobQueue',
		component: page(() => import('@/pages/admin/federation-job-queue.vue')),
	}, {
		path: '/job-queue',
		name: 'jobQueue',
		component: page(() => import('@/pages/admin/job-queue.vue')),
		query: { queue: 'queue' },
		reuseOnPropsChange: ['queue'],
	}, {
		path: '/files',
		name: 'files',
		component: page(() => import('@/pages/admin/files.vue')),
	}, {
		path: '/federation',
		name: 'federation',
		component: page(() => import('@/pages/admin/federation.vue')),
	}, {
		path: '/announcements',
		name: 'announcements',
		component: page(() => import('@/pages/admin/announcements.vue')),
	}, {
		path: '/ads',
		name: 'ads',
		component: page(() => import('@/pages/admin/ads.vue')),
	}, {
		path: '/roles/:id/edit',
		name: 'roles',
		component: page(() => import('@/pages/admin/roles.edit.vue')),
	}, {
		path: '/roles/new',
		name: 'roles',
		component: page(() => import('@/pages/admin/roles.edit.vue')),
	}, {
		path: '/roles/:id',
		name: 'roles',
		component: page(() => import('@/pages/admin/roles.role.vue')),
	}, {
		path: '/roles',
		name: 'roles',
		component: page(() => import('@/pages/admin/roles.vue')),
	}, {
		path: '/database',
		name: 'database',
		component: page(() => import('@/pages/admin/database.vue')),
	}, {
		path: '/abuses',
		name: 'abuses',
		component: page(() => import('@/pages/admin/abuses.vue')),
	}, {
		path: '/modlog',
		name: 'modlog',
		component: page(() => import('@/pages/admin/modlog.vue')),
	}, {
		path: '/settings',
		name: 'settings',
		component: page(() => import('@/pages/admin/settings.vue')),
	}, {
		path: '/article-categories',
		name: 'article-categories',
		component: page(() => import('@/pages/admin/article-categories.vue')),
	}, {
		path: '/article-tags',
		name: 'article-tags',
		component: page(() => import('@/pages/admin/article-tags.vue')),
	}, {
		path: '/payments',
		name: 'payments',
		component: page(() => import('@/pages/admin/payments.vue')),
	}, {
		path: '/branding',
		name: 'branding',
		component: page(() => import('@/pages/admin/branding.vue')),
	}, {
		path: '/moderation',
		name: 'moderation',
		component: page(() => import('@/pages/admin/moderation.vue')),
	}, {
		path: '/email-settings',
		name: 'email-settings',
		component: page(() => import('@/pages/admin/email-settings.vue')),
	}, {
		path: '/object-storage',
		name: 'object-storage',
		component: page(() => import('@/pages/admin/object-storage.vue')),
	}, {
		path: '/security',
		name: 'security',
		component: page(() => import('@/pages/admin/security.vue')),
	}, {
		path: '/relays',
		name: 'relays',
		component: page(() => import('@/pages/admin/relays.vue')),
	}, {
		path: '/external-services',
		name: 'external-services',
		component: page(() => import('@/pages/admin/external-services.vue')),
	}, {
		path: '/performance',
		name: 'performance',
		component: page(() => import('@/pages/admin/performance.vue')),
	}, {
		path: '/invites',
		name: 'invites',
		component: page(() => import('@/pages/admin/invites.vue')),
	}, {
		path: '/abuse-report-notification-recipient',
		name: 'abuse-report-notification-recipient',
		component: page(() => import('@/pages/admin/abuse-report/notification-recipient.vue')),
	}, {
		path: '/system-webhook',
		name: 'system-webhook',
		component: page(() => import('@/pages/admin/system-webhook.vue')),
	}, {
		path: '/',
		component: page(() => import('@/pages/_empty_.vue')),
	}, {
		path: '/:(*)',
		name: 'adminNotFound',
		component: page(() => import('@/pages/admin/not-found.vue')),
		notFound: true,
	}],
}, {
	path: '/my/notifications',
	name: 'notifications',
	component: page(() => import('@/pages/notifications/index.vue')),
	loginRequired: true,
	// 具体路径必须排在 /:initialTab? 前面，否则会被当作通知分类。
	children: [{
		path: '/follow-requests',
		component: page(() => import('@/pages/follow-requests.vue')),
	}, {
		path: '/announcements',
		component: page(() => import('@/pages/announcements.vue')),
	}, {
		path: '/:initialTab?',
		component: page(() => import('@/pages/notifications.vue')),
		reuseOnPropsChange: ['initialTab'],
	}],
}, {
	path: '/timeline/list/:listId',
	component: page(() => import('@/pages/user-list-timeline.vue')),
	loginRequired: true,
}, {
	path: '/timeline/antenna/:antennaId',
	component: page(() => import('@/pages/antenna-timeline.vue')),
	loginRequired: true,
}, {
	path: '/clicker',
	component: page(() => import('@/pages/clicker.vue')),
	loginRequired: true,
}, {
	path: '/games',
	component: page(() => import('@/pages/games.vue')),
	loginRequired: false,
}, {
	path: '/bubble-game',
	component: page(() => import('@/pages/drop-and-fusion.vue')),
	loginRequired: true,
}, {
	path: '/reversi',
	component: page(() => import('@/pages/reversi/index.vue')),
	loginRequired: false,
}, {
	path: '/reversi/g/:gameId',
	component: page(() => import('@/pages/reversi/game.vue')),
	loginRequired: false,
}, {
	path: '/qr',
	component: page(() => import('@/pages/qr.vue')),
	loginRequired: true,
}, {
	path: '/debug',
	component: page(() => import('@/pages/debug.vue')),
	loginRequired: false,
}, {
	// テスト用リダイレクト設定。ログイン中ユーザのプロフィールにリダイレクトする
	path: '/redirect-test',
	redirect: $i ? `@${$i.username}` : '/',
	loginRequired: true,
}, {
	path: '/:(*)',
	component: page(() => import('@/pages/not-found.vue')),
	notFound: true,
}] as const satisfies RouteDef[];
