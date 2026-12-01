/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { computed } from 'vue';
import { resolveInstanceIconUrl } from '@@/js/instance-branding.js';
import { instance } from '@/instance.js';

export { DEFAULT_INSTANCE_ICON_URL } from '@@/js/instance-branding.js';

export const instanceIconUrl = computed(() => resolveInstanceIconUrl(instance.iconUrl));

// 横向字标保留独立配置；未配置时由调用方显示站点图标和站名。
export const instanceWordmarkUrl = computed(() => instance.logoImageUrl?.trim() || null);
