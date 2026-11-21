/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import type { StoryObj } from '@storybook/vue3';
import MkUserRoles from './MkUserRoles.vue';

const roles = [
	{ id: 'creator', name: '原创作者', color: '#d97706', iconUrl: null, description: '持续分享原创文章、摄影和设计作品。', displayOrder: 10 },
	{ id: 'photographer', name: '摄影师', color: '#3b82f6', iconUrl: '/client-assets/about-icon.png', description: '用影像记录生活。', displayOrder: 5 },
];

export const Default = {
	render(args) {
		return {
			components: { MkUserRoles },
			setup: () => ({ args }),
			template: '<div style="max-width: 320px"><MkUserRoles v-bind="args"/></div>',
		};
	},
	args: { user: { badgeRoles: [roles[0]] } },
	parameters: { layout: 'centered' },
} satisfies StoryObj<typeof MkUserRoles>;

export const Compact = {
	...Default,
	args: { ...Default.args, compact: true },
} satisfies StoryObj<typeof MkUserRoles>;

export const Large = {
	...Default,
	args: { ...Default.args, large: true },
} satisfies StoryObj<typeof MkUserRoles>;

export const DefaultPalette = {
	...Default,
	args: { user: { badgeRoles: [{ ...roles[0], name: '新角色', color: null }] } },
} satisfies StoryObj<typeof MkUserRoles>;

export const LongName = {
	...Default,
	args: { user: { badgeRoles: [{ ...roles[0], name: '拥有很长名称的社区创作者' }] } },
} satisfies StoryObj<typeof MkUserRoles>;

export const InsideUserLink = {
	...LongName,
	args: { ...LongName.args, compact: true },
} satisfies StoryObj<typeof MkUserRoles>;

export const NoBadgeWorn = {
	...Default,
	args: { user: { badgeRoles: [] } },
} satisfies StoryObj<typeof MkUserRoles>;

export const Administrator = {
	...Default,
	args: { user: { host: null, staffRole: 'administrator', badgeRoles: [] } },
} satisfies StoryObj<typeof MkUserRoles>;

export const Moderator = {
	...Default,
	args: { user: { host: null, staffRole: 'moderator', badgeRoles: [] } },
} satisfies StoryObj<typeof MkUserRoles>;

export const StaffWithPersonalBadge = {
	...Default,
	args: { user: { host: null, staffRole: 'administrator', badgeRoles: [roles[0]] } },
} satisfies StoryObj<typeof MkUserRoles>;

export const StaffBadgeDeduplicated = {
	...Default,
	args: { user: { host: null, staffRole: 'moderator', badgeRoles: [{ ...roles[0], name: '社区审核员', isModerator: true }] } },
} satisfies StoryObj<typeof MkUserRoles>;
