/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { StoryObj } from '@storybook/vue3';
import MkDrive from './MkDrive.vue';
import MkDriveContents from './MkDriveContents.vue';
import { Default as DriveStory } from './MkDrive.stories.impl.js';

export const Default = {
	render() {
		return {
			components: { MkDrive, MkDriveContents },
			template: '<div style="width: 800px; height: 600px;"><MkDrive><template #content><MkDriveContents/></template></MkDrive></div>',
		};
	},
	parameters: DriveStory.parameters,
} satisfies StoryObj<typeof MkDriveContents>;
