/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { Locale } from './autogen/locale.js';

type Title = (locale: Locale, parameter: string, categories: readonly { id: string; name: string }[]) => string;

export function formatUserPageTitle(user: { name?: string | null; username: string }, locale: Locale): string {
	return locale.userHomeTitle.replace('{name}', () => user.name?.trim() || user.username);
}

const publicDocumentPath = /^\/(?:privacy-policy|terms-of-service|about)\/?$/;
export function isPublicDocumentPath(fullPath: string): boolean {
	return publicDocumentPath.test(fullPath.split(/[?#]/, 1)[0]);
}

const loginEntryPaths = [
	publicDocumentPath,
	/^\/reset-password(?:\/[^/]+)?\/?$/,
	/^\/(?:signup-complete|verify-email|auth|miauth)\/[^/]+\/?$/,
	/^\/oauth\/authorize\/?$/,
];

export function requiresSiteLogin(fullPath: string, loggedIn: boolean, loginRequired: boolean): boolean {
	if (loggedIn || !loginRequired) return false;
	const path = fullPath.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
	return !loginEntryPaths.some(pattern => pattern.test(path));
}

const titles: Record<string, Title> = {
	'/': l => l.home,
	'/reset-password': l => l.resetPassword,
	'/authorize-follow': l => l.lookup,
	'/authorize_interaction': l => l.lookup,
	'/install-extentions': l => l._externalResourceInstaller.title,
	'/redirect-test': l => l.home,
	'/my/content/activity': l => l.home,
	'/games': l => l.games,
	'/bubble-game': l => l.bubbleGame,
	'/reversi': l => l._reversi.reversi,
	'/clicker': l => l.cookieClicker,
	'/articles/new': l => l._article.publish,
	'/compose': l => l.newNote,
	'/timeline': l => l.timeline,
	'/chat': l => l.chat,
	'/chat/groups': l => l.chat,
	'/chat/search': l => l.chat,
	'/chat/invitations': l => l._chat.invitations,
	'/chat/joining-rooms': l => l._chat.joiningRooms,
	'/chat/owned-rooms': l => l._chat.yourRooms,
	'/privacy-policy': l => l.privacyPolicy,
	'/terms-of-service': l => l._signup.userAgreement,
	'/announcements': l => l.announcements,
	'/about': l => l._aboutSite.title,
	'/feedback': l => l._feedback.title,
	'/invite': l => l.invite,
	'/ads': l => l.ads,
	'/search': l => l.search,
	'/lookup': l => l.lookup,
	'/share': l => l.share,
	'/api-console': l => l._apiConsole.title,
	'/scratchpad': l => l.scratchpad,
	'/preview': l => l.preview,
	'/oauth/authorize': () => 'OAuth',
	'/pages': l => l.pages,
	'/pages/new': l => l._pages.newPage,
	'/pages/my': l => l.pages,
	'/pages/liked': l => l.pages,
	'/play': l => l.play,
	'/play/new': l => l._play.new,
	'/play/search': l => l.play,
	'/play/latest': l => l.play,
	'/play/my': l => l.play,
	'/play/liked': l => l.play,
	'/gallery': l => l.gallery,
	'/gallery/new': l => l.postToGallery,
	'/gallery/my': l => l.gallery,
	'/gallery/liked': l => l.gallery,
	'/channels': l => l.channel,
	'/channels/new': l => l._channel.create,
	'/channels/following': l => l.channel,
	'/channels/favorites': l => l.channel,
	'/channels/owned': l => l.channel,
	'/channels/search': l => l.channel,
	'/custom-emojis-manager': l => l.customEmojis,
	'/avatar-decorations': l => l.avatarDecorations,
	'/install-extensions': l => l._externalResourceInstaller.title,
	'/shop': l => l._marketplace.title,
	'/membership': l => l._floatingTools.membership,
	'/cart': l => l._floatingTools.cart,
	'/coupons': l => l._floatingTools.coupons,
	'/community-ranking': l => l.communityRanking,
	'/checkin': l => l._checkin.dailyCheckin,
	'/qr': l => l.qr,
	'/debug': () => 'DEBUG ROOM',
	'/my': l => l.home,
	'/my/menu': l => l._myCenter.title,
	'/my/content/notes': l => l._myCenter.myNotes,
	'/my/content/articles': l => l._myCenter.myArticles,
	'/my/content/gallery': l => l._myCenter.myGallery,
	'/my/content/flashs': l => l._myCenter.myFlashs,
	'/my/wallet': l => l._wallet.overview,
	'/my/wallet/transactions': l => l._wallet.transactions,
	'/my/wallet/red-packets': l => l._redPacket.history,
	'/my/wallet/transfers': l => l._transfer.history,
	'/my/products': l => l._marketplace.myProducts,
	'/my/products/new': l => l._marketplace.publishProduct,
	'/my/orders': l => l._myCenter.purchases,
	'/my/sales': l => l._marketplace.sales,
	'/my/drive': l => l.drive,
	'/my/favorites': l => l.favorites,
	'/my/clips': l => l.clips,
	'/my/lists': l => l.manageLists,
	'/my/antennas': l => l.manageAntennas,
	'/my/antennas/create': l => l.createAntenna,
	'/my/benefits': l => l._benefits.title,
	'/my/achievements': l => l._myCenter.myAchievements,
	'/my/notifications': l => l.notifications,
	'/my/notifications/follow-requests': l => l.followRequests,
	'/settings': l => l.settings,
	'/settings/profile': l => l.profile,
	'/settings/avatar-decoration': l => l.avatarDecorations,
	'/settings/role-badges': l => l._role._publicPage.wearBadge,
	'/settings/privacy': l => l.privacy,
	'/settings/emoji-palette': l => l.emojiPalette,
	'/settings/drive': l => l.drive,
	'/settings/drive/cleaner': l => l.drivecleaner,
	'/settings/notifications': l => l.notifications,
	'/settings/email': l => l.email,
	'/settings/security': l => l.security,
	'/settings/preferences': l => l.preferences,
	'/settings/theme': l => l.theme,
	'/settings/theme/install': l => l._theme.install,
	'/settings/theme/manage': l => l._theme.manage,
	'/settings/theme/editor': l => l.themeEditor,
	'/settings/navbar': l => l.navbar,
	'/settings/statusbar': l => l.statusbar,
	'/settings/sounds': l => l.sounds,
	'/settings/plugin': l => l.plugins,
	'/settings/plugin/install': l => l._plugin.install,
	'/settings/account-data': l => l._settings.accountData,
	'/settings/mute-block': l => l.muteAndBlock,
	'/settings/connect': l => l._settings.serviceConnection,
	'/settings/apps': l => l.installedApps,
	'/settings/webhook/new': l => l._webhookSettings.createWebhook,
	'/settings/deck': l => l.switchUi,
	'/settings/custom-css': l => l.customCss,
	'/settings/profiles': l => l._preferencesProfile.manageProfiles,
	'/settings/accounts': l => l.manageAccounts,
	'/settings/registry': l => l.registry,
	'/settings/other': l => l.otherSettings,
	'/admin': l => l._adminMenu._groups.dashboard,
	'/admin/overview': l => l._adminMenu._groups.dashboard,
	'/admin/charts': l => l._adminMenu.charts,
	'/admin/users': l => l._adminMenu.users,
	'/admin/registration': l => l._adminMenu.registration,
	'/admin/files': l => l._adminMenu.files,
	'/admin/wallet': l => l._wallet.adminTitle,
	'/admin/benefits': l => l._benefits.adminTitle,
	'/admin/emojis': l => l._adminMenu.emojis,
	'/admin/emojis2': l => l._adminMenu.emojis,
	'/admin/avatar-decorations': l => l.avatarDecorations,
	'/admin/federation-job-queue': l => l._adminMenu.federationJobs,
	'/admin/job-queue': l => l._adminMenu.jobs,
	'/admin/federation': l => l._adminMenu.instances,
	'/admin/federation-settings': l => l._adminMenu.federationSettings,
	'/admin/announcements': l => l._adminMenu.announcements,
	'/admin/ads': l => l._adminMenu.ads,
	'/admin/roles': l => l._adminMenu.roles,
	'/admin/roles/new': l => l._role.new,
	'/admin/database': l => l._adminMenu.database,
	'/admin/abuses': l => l.abuseReports,
	'/admin/modlog': l => l._adminMenu.logs,
	'/admin/settings': l => l.general,
	'/admin/article-categories': l => l._adminMenu.articleTaxonomy,
	'/admin/article-tags': l => l._adminMenu.articleTaxonomy,
	'/admin/payments': l => l._payments.title,
	'/admin/branding': l => l._adminMenu.branding,
	'/admin/moderation': l => l._adminMenu.moderation,
	'/admin/email-settings': l => l._adminMenu.email,
	'/admin/object-storage': l => l.objectStorage,
	'/admin/security': l => l._adminMenu.security,
	'/admin/relays': l => l._adminMenu.relays,
	'/admin/external-services': l => l._adminMenu.externalServices,
	'/admin/performance': l => l._adminMenu.performance,
	'/admin/invites': l => l.invitationCode,
	'/admin/abuse-report-notification-recipient': l => l.abuseReportNotificationSettings,
	'/admin/system-webhook': l => l._adminMenu.systemWebhook,
};

const detailTitles: [RegExp, Title][] = [
	[/^\/@[^/]+\/pages\/.+$/, () => ''],
	[/^\/@[^/]+(?:\/(?!raw$)[^/]+)?$/, () => ''],
	[/^\/users\/[^/]+$/, () => ''],
	[/^\/notes\/[^/]+$/, () => ''],
	[/^\/articles\/category\/([^/]+)$/, (l, id, categories) => categories.find(category => category.id === id)?.name ?? l._article.category],
	[/^\/articles\/tag\/([^/]+)$/, (_, tag) => `#${tag}`],
	[/^\/articles\/edit\/[^/]+$/, l => l._article.edit],
	[/^\/articles\/[^/]+$/, () => ''],
	[/^\/(?:list|my\/lists|timeline\/list)\/[^/]+$/, () => ''],
	[/^\/timeline\/antenna\/[^/]+$/, () => ''],
	[/^\/clips\/[^/]+$/, () => ''],
	[/^\/my\/drive\/file\/[^/]+$/, l => l._fileViewer.title],
	[/^\/my\/drive\/folder\/[^/]+$/, () => ''],
	[/^\/my\/antennas\/[^/]+$/, l => l.editAntenna],
	[/^\/my\/notifications\/[^/]+$/, l => l.notifications],
	[/^\/my\/products\/[^/]+\/edit$/, l => l._marketplace.editProduct],
	[/^\/orders\/[^/]+\/result$/, l => l._marketplace.purchaseResult],
	[/^\/products\/[^/]+$/, () => ''],
	[/^\/chat\/messages\/[^/]+$/, l => l.chat],
	[/^\/chat\/(?:user|room)\/[^/]+$/, () => ''],
	[/^\/chat\/room\/[^/]+\/members$/, l => l._chat.members],
	[/^\/chat\/room\/[^/]+\/announcement$/, l => l._chat.announcement],
	[/^\/(?:instance-info|user-tags|tags)\/([^/]+)$/, (_, value) => value],
	[/^\/settings\/webhook\/edit\/[^/]+$/, l => l._webhookSettings.modifyWebhook],
	[/^\/settings\/registry\/(?:keys|value)\/[^/]+(?:\/.*)?$/, l => l.registry],
	[/^\/reset-password\/[^/]+$/, l => l.resetPassword],
	[/^\/signup-complete\/[^/]+$/, l => l.signup],
	[/^\/verify-email\/[^/]+$/, l => l.email],
	[/^\/announcements\/[^/]+$/, () => ''],
	[/^\/auth\/[^/]+$/, l => l._auth.shareAccessTitle],
	[/^\/miauth\/[^/]+$/, () => 'MiAuth'],
	[/^\/pages\/edit\/[^/]+$/, l => l._pages.editPage],
	[/^\/play\/[^/]+\/edit$/, l => l._play.edit],
	[/^\/play\/[^/]+$/, () => ''],
	[/^\/gallery\/[^/]+\/edit$/, l => l.edit],
	[/^\/gallery\/[^/]+$/, () => ''],
	[/^\/channels\/[^/]+\/edit$/, l => l._channel.edit],
	[/^\/channels\/[^/]+\/members$/, l => l._channel.members],
	[/^\/channels\/[^/]+$/, () => ''],
	[/^\/admin\/user\/[^/]+$/, () => ''],
	[/^\/admin\/file\/[^/]+$/, () => ''],
	[/^\/admin\/roles\/[^/]+\/edit$/, l => l._role.edit],
	[/^\/admin\/roles\/[^/]+$/, () => ''],
	[/^\/reversi\/g\/[^/]+$/, l => l._reversi.reversi],
];

const adminOnlyPages = new Set([
	'/admin/registration', '/admin/moderation', '/admin/article-categories', '/admin/article-tags', '/admin/wallet',
	'/admin/benefits', '/admin/payments', '/admin/federation-settings', '/admin/settings', '/admin/branding',
	'/admin/security', '/admin/email-settings', '/admin/external-services', '/admin/database', '/admin/object-storage',
	'/admin/performance', '/admin/roles/new',
]);

export function isAdminOnlyPage(path: string): boolean {
	return adminOnlyPages.has(path) || /^\/admin\/roles\/[^/]+\/edit$/.test(path);
}

// Only page labels depend on this hint. The router and APIs still enforce access themselves.
type PageTitleAudience = 'member' | 'moderator' | 'admin' | 'emojis' | 'decorations' | 'chat';

export function getPageTitleAudience(path: string): PageTitleAudience | undefined {
	if (/^\/(?:admin\/)?avatar-decorations$/.test(path)) return 'decorations';
	if (/^\/(?:custom-emojis-manager|admin\/emojis2?)$/.test(path)) return 'emojis';
	if (isAdminOnlyPage(path)) return 'admin';
	if (/^\/admin(?:\/|$)/.test(path)) return 'moderator';
	if (/^\/chat(?:\/|$)/.test(path)) return 'chat';
	if (/^\/(?:my|settings)(?:\/|$)/.test(path)) return 'member';
	if (/^\/(?:cart|coupons|checkin|compose|lookup|share|api-console|install-extentions|install-extensions|qr|clicker|bubble-game|authorize-follow|authorize_interaction)$/.test(path)) return 'member';
	if (/^\/(?:articles|pages|play|gallery|channels)\/new$|^\/(?:articles|pages)\/edit\/[^/]+$|^\/(?:play|gallery|channels)\/[^/]+\/edit$|^\/orders\/[^/]+\/result$|^\/timeline\/(?:list|antenna)\/[^/]+$/.test(path)) return 'member';
	return undefined;
}

function decodeParameter(parameter: string): string {
	try {
		return decodeURIComponent(parameter);
	} catch {
		return parameter;
	}
}

export function getPageTitle(fullPath: string, locale: Locale, categories: readonly { id: string; name: string }[] = []): string | undefined {
	const path = fullPath.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
	if (Object.hasOwn(titles, path)) return titles[path](locale, '', categories);
	for (const [pattern, title] of detailTitles) {
		const match = pattern.exec(path);
		if (!match) continue;
		return title(locale, decodeParameter(match[1] ?? ''), categories);
	}
	return undefined;
}
