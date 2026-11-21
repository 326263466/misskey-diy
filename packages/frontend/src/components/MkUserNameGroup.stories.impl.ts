/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import type { StoryObj } from '@storybook/vue3';
import type { ComponentProps } from 'vue-component-type-helpers';
import MkUserNameGroup from './MkUserNameGroup.vue';
import MkUserRoles from './MkUserRoles.vue';

type Args = ComponentProps<typeof MkUserNameGroup> & { name: string; roles: { name: string }[] };

export const Default = {
	render(args) {
		return {
			components: { MkUserNameGroup, MkUserRoles },
			setup: () => ({ args }),
			template: '<div style="display: flex; flex-wrap: wrap; align-items: center; gap: var(--MI-userIdentityGap); max-width: 240px"><MkUserNameGroup v-bind="args"><span style="min-width: 0; overflow: hidden; text-overflow: ellipsis">{{ args.name }}</span></MkUserNameGroup><MkUserRoles :user="{ badgeRoles: args.roles }" compact/></div>',
		};
	},
	args: { user: { isBot: true }, name: '社区助手', roles: [] as { name: string }[] },
	parameters: { layout: 'centered' },
} satisfies StoryObj<Args>;

export const WithBadge = {
	...Default,
	args: { ...Default.args, roles: [{ name: '社区服务' }] },
} satisfies StoryObj<Args>;

export const LongName = {
	...WithBadge,
	args: { ...WithBadge.args, name: '这个机器人的名称很长，也应让图标始终紧跟名称' },
} satisfies StoryObj<Args>;

export const OrdinaryUser = {
	...Default,
	args: { ...Default.args, user: { isBot: false }, name: '社区成员' },
} satisfies StoryObj<Args>;
