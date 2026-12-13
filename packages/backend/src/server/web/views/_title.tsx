/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { formatPageTitle } from 'i18n/const';
import type { getPageTitleAudience } from 'i18n/const';

export type MemberTitle = {
	title: string;
	deniedTitle?: string;
	audience?: ReturnType<typeof getPageTitleAudience>;
};

export function DocumentTitle({ pageTitle, siteName, memberTitle, bootErrorTitle }: {
	pageTitle?: string;
	siteName: string;
	memberTitle?: MemberTitle;
	bootErrorTitle?: string;
}) {
	return (
		<>
			<title safe
				data-page-title={pageTitle ?? ''}
				data-boot-error-title={bootErrorTitle && formatPageTitle(bootErrorTitle, siteName)}
				data-member-page-title={memberTitle?.title}
				data-member-title={memberTitle && formatPageTitle(memberTitle.title, siteName)}
				data-denied-page-title={memberTitle?.deniedTitle}
				data-denied-title={memberTitle?.deniedTitle && formatPageTitle(memberTitle.deniedTitle, siteName)}
				data-audience={memberTitle?.audience}
			>{formatPageTitle(pageTitle, siteName)}</title>
			{memberTitle ? <script>{`
				try {
					const account = JSON.parse(localStorage.getItem('account'));
					if (account) {
						const title = document.querySelector('title');
						const data = title.dataset;
						const moderator = account.isAdmin || account.isModerator;
						const access = {
							member: true,
							admin: account.isAdmin,
							moderator,
							emojis: account.isAdmin || account.policies?.canManageCustomEmojis,
							decorations: account.isAdmin || account.policies?.canManageAvatarDecorations,
							chat: account.policies?.chatAvailability !== 'unavailable',
						};
						const allowed = access[data.audience ?? 'member'] && (moderator || !location.pathname.startsWith('/admin/'));
						title.textContent = allowed ? data.memberTitle : data.deniedTitle ?? title.textContent;
						data.pageTitle = allowed ? data.memberPageTitle : data.deniedPageTitle ?? data.pageTitle;
					}
				} catch {}
			`}</script> : null}
		</>
	);
}
