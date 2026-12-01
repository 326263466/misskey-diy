/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { expect, userEvent, within } from '@storybook/test';
import type { StoryObj } from '@storybook/vue3';
import { onBeforeUnmount, ref } from 'vue';
import MkSignupServerRules from './MkSignupDialog.rules.vue';
import { i18n } from '@/i18n.js';
import { instance } from '@/instance.js';

type PolicySettings = Pick<typeof instance, 'tosUrl' | 'privacyPolicyUrl' | 'loginRequired'>;

export const Empty = {
	render(args) {
		return {
			components: { MkSignupServerRules },
			setup() {
				const previous = {
					loginRequired: instance.loginRequired,
					tosUrl: instance.tosUrl,
					privacyPolicyUrl: instance.privacyPolicyUrl,
				};
				Object.assign(instance, args);
				onBeforeUnmount(() => Object.assign(instance, previous));
				return { agreed: ref(false) };
			},
			template: '<MkSignupServerRules v-model="agreed"/>',
		};
	},
	async play({ canvasElement, args }) {
		const canvas = within(canvasElement);
		const checkbox = canvas.getByRole('checkbox');
		expect(checkbox).not.toBeChecked();
		const agreement = canvas.getByRole('link', { name: i18n.ts._signup.userAgreement });
		expect(agreement).toHaveAttribute('href', args.tosUrl || '/terms-of-service');
		expect(agreement).toHaveAttribute('target', '_blank');
		expect(agreement.closest('label')).toBeNull();
		const privacy = canvas.getByRole('link', { name: i18n.ts.privacyPolicy });
		expect(privacy).toHaveAttribute('href', args.privacyPolicyUrl || '/privacy-policy');
		expect(privacy).toHaveAttribute('target', '_blank');
		expect(privacy.closest('label')).toBeNull();
		expect(canvas.queryByRole('region')).toBeNull();
		await userEvent.click(canvas.getByText(i18n.ts._signup.consent));
		expect(checkbox).toBeChecked();
	},
	args: {
		loginRequired: false,
		tosUrl: null,
		privacyPolicyUrl: null,
	},
	parameters: {
		layout: 'centered',
	},
} satisfies StoryObj<PolicySettings>;

export const ConfiguredPolicies = {
	...Empty,
	args: {
		loginRequired: false,
		tosUrl: 'https://example.com/tos',
		privacyPolicyUrl: 'https://example.com/privacy',
	},
} satisfies StoryObj<PolicySettings>;

export const ClosedSitePolicies = {
	...Empty,
	args: {
		loginRequired: true,
		tosUrl: null,
		privacyPolicyUrl: null,
	},
} satisfies StoryObj<PolicySettings>;
