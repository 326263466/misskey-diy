/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { canOpenAdminChild } from './page-access.js';
import type { AdminViewer } from './page-access.js';
import type { Locale } from 'i18n';
import { navigationIcons } from '@/navigation-icons.js';

type View = { path: string; text: string; hasOwnTitle?: boolean };
type Destination = View & { icon: string; children?: string[]; views?: View[] };

export function getAdminMenu(strings: Locale, viewer: AdminViewer | null, activePath?: string) {
	if (!viewer?.isAdmin && !viewer?.isModerator) return [];
	const menu = strings._adminMenu;
	const groups: { title?: string; icon?: string; items: Destination[] }[] = [{
		items: [
			{
				path: '/overview', text: menu._groups.dashboard, icon: 'ti ti-dashboard',
				children: ['/charts'],
			},
		],
	}, {
		title: strings._menuGroup.userManagement, icon: 'ti ti-users-group', items: [
			{ path: '/users', text: menu.users, icon: 'ti ti-users', children: ['/user/:userId'] },
			{ path: '/roles', text: menu.roles, icon: 'ti ti-badges', children: ['/roles/:id', '/roles/new', '/roles/:id/edit'] },
		],
	}, {
		title: menu._groups.governance, icon: 'ti ti-gavel', items: [
			{ path: '/abuses', text: strings.abuseReports, icon: navigationIcons.abuseReports, children: ['/abuse-report-notification-recipient'] },
			{ path: '/moderation', text: menu.moderation, icon: 'ti ti-filter' },
			{ path: '/modlog', text: menu.logs, icon: 'ti ti-list-search' },
		],
	}, {
		title: menu._groups.content, icon: 'ti ti-books', items: [
			{ path: '/files', text: menu.files, icon: navigationIcons.drive, children: ['/file/:fileId'] },
			{ path: '/article-categories', text: menu.articleTaxonomy, icon: 'ti ti-category', views: [{ path: '/article-tags', text: strings._article.tags }] },
			{ path: '/emojis', text: menu.emojis, icon: 'ti ti-icons', views: [{ path: '/emojis2', text: menu.emojisBeta }] },
			{ path: '/avatar-decorations', text: strings.avatarDecorations, icon: 'ti ti-sparkles' },
		],
	}, {
		title: menu._groups.operations, icon: 'ti ti-rocket', items: [
			{ path: '/registration', text: menu.registration, icon: 'ti ti-door-enter', views: [
				{ path: '/registration#reserved-usernames', text: strings.preservedUsernames },
			] },
			{ path: '/invites', text: strings.invitationCode, icon: 'ti ti-ticket' },
			{ path: '/announcements', text: menu.announcements, icon: navigationIcons.announcements },
			{ path: '/ads', text: menu.ads, icon: 'ti ti-ad' },
		],
	}, {
		title: menu._groups.commerce, icon: 'ti ti-coins', items: [
			{ path: '/wallet', text: strings._wallet.adminTitle, icon: 'ti ti-wallet' },
			{ path: '/benefits', text: strings._benefits.adminTitle, icon: 'ti ti-qrcode' },
			{ path: '/payments', text: strings._payments.title, icon: 'ti ti-percentage' },
		],
	}, {
		title: strings._menuGroup.federation, icon: 'ti ti-world', items: [
			{ path: '/federation', text: menu.instances, icon: 'ti ti-whirl' },
			{ path: '/federation-settings', text: menu.federationSettings, icon: 'ti ti-adjustments', views: [
				{ path: '/federation-settings#federation-hosts', text: menu.federationHosts },
			] },
			{ path: '/relays', text: menu.relays, icon: 'ti ti-planet' },
			{ path: '/federation-job-queue', text: menu.federationJobs, icon: 'ti ti-activity' },
		],
	}, {
		title: menu._groups.site, icon: 'ti ti-tool', items: [
			{ path: '/settings', text: strings.general, icon: navigationIcons.settings },
			{ path: '/branding', text: menu.branding, icon: 'ti ti-paint' },
			{ path: '/security', text: menu.security, icon: 'ti ti-lock' },
			{ path: '/email-settings', text: menu.email, icon: 'ti ti-mail' },
			{ path: '/external-services', text: menu.externalServices, icon: 'ti ti-plug-connected' },
			{ path: '/system-webhook', text: menu.systemWebhook, icon: 'ti ti-webhook' },
		],
	}, {
		title: menu._groups.system, icon: 'ti ti-server', items: [
			{ path: '/job-queue', text: menu.jobs, icon: 'ti ti-clock-play' },
			{ path: '/database', text: menu.database, icon: 'ti ti-database' },
			{ path: '/object-storage', text: strings.objectStorage, icon: 'ti ti-cloud' },
			{ path: '/performance', text: menu.performance, icon: 'ti ti-bolt' },
		],
	}];
	return groups.map(({ title, icon, items }) => ({
		title, icon, collapsible: title != null,
		items: items.filter(item => canOpenAdminChild(item.path, viewer)).map(item => {
			const views = (item.views ?? []).filter(view => canOpenAdminChild(view.path.split('#')[0], viewer));
			const activeView = views.find(view => view.path === activePath);
			return {
				to: `/admin${item.path}`, text: item.text, icon: item.icon, views,
				active: activePath === item.path || activeView != null || (activePath != null && item.children?.includes(activePath) === true),
				breadcrumb: activeView?.hasOwnTitle ? activeView.text : item.text,
			};
		}),
	})).filter(group => group.items.length > 0);
}

export function getAdminShortcuts(menu: ReturnType<typeof getAdminMenu>) {
	const items = new Map(menu.flatMap(group => group.items.map(item => [item.to, item] as const)));
	return ['/admin/users', '/admin/abuses', '/admin/files', '/admin/announcements', '/admin/emojis', '/admin/invites', '/admin/job-queue', '/admin/settings']
		.flatMap(path => items.get(path) ?? []);
}
